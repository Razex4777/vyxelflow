/**
 * API Playground — Chat interface to test your API key
 * =====================================================
 * Slim orchestrator that composes sub-components from ./playground/.
 * Supports streaming, multimodal input (image + audio), and reasoning output.
 *
 * Keys are never stored — used only for the current browser session.
 */

import { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Bot, AlertTriangle } from 'lucide-react';
import { cn } from '../../utils/cn';
import { useApiKeys } from './hooks';
import { supabase } from '../../supabase';

import {
  MessageBubble,
  ConfigBar,
  ChatInput,
  useMediaAttachments,
  API_BASE,
  MODELS,
  fadeUp,
  type ChatMessage,
} from './playground';

/* ═══════════════════════════════════════════════════════════════════ */

/** Parse OpenAI multimodal content array for images */
function extractImagesFromContent(
  content: unknown,
): { text: string; images: { url: string; alt?: string }[] } {
  // If it's an array (multimodal), parse text/image_url parts
  if (Array.isArray(content)) {
    let text = '';
    const images: { url: string; alt?: string }[] = [];
    for (const part of content) {
      if (part.type === 'text') text += part.text;
      if (part.type === 'image_url') {
        images.push({ url: part.image_url.url });
      }
    }
    return { text, images };
  }
  // Also detect markdown images in plain string content
  if (typeof content === 'string') {
    const mdImageRegex = /!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)/g;
    const images: { url: string; alt?: string }[] = [];
    let match;
    while ((match = mdImageRegex.exec(content)) !== null) {
      images.push({ url: match[2], alt: match[1] || undefined });
    }
    // Strip markdown images from text for clean display
    const cleanText = images.length > 0
      ? content.replace(mdImageRegex, '').trim()
      : content;
    return { text: cleanText, images };
  }
  return { text: String(content ?? ''), images: [] };
}

/* ═══════════════════════════════════════════════════════════════════ */

const ApiPlayground = () => {
  const { keys, loading: keysLoading } = useApiKeys();
  const activeKeys = keys;

  /* ── Core state ── */
  const [selectedKeyId, setSelectedKeyId] = useState<string>('');
  const [selectedModel, setSelectedModel] = useState(MODELS[0].id);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);

  /* ── Media attachments (image + audio) ── */
  const media = useMediaAttachments();

  /* ── Refs ── */
  const chatEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  /* ── Auto-deselect deleted keys ── */
  useEffect(() => {
    if (!selectedKeyId) return;
    if (activeKeys.length === 0) {
      setSelectedKeyId('');
      setMessages([]);
      return;
    }
    const stillExists = activeKeys.some(k => k.id === selectedKeyId);
    if (!stillExists) {
      setSelectedKeyId('');
      setMessages([]);
    }
  }, [activeKeys, selectedKeyId]);

  /* ── Auto-scroll ── */
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  /* ── Derived ── */
  const selectedKey = activeKeys.find(k => k.id === selectedKeyId);
  const isReady = !!selectedKey && !!selectedModel;

  /* ── Clear chat ── */
  const clearChat = useCallback(() => setMessages([]), []);

  /* ════════════════════════════════════════════════════════════════ */
  /* ── SEND MESSAGE ── */
  /* ════════════════════════════════════════════════════════════════ */
  const handleSend = useCallback(async () => {
    if ((!input.trim() && !media.attachedImage && !media.audioBlob) || !isReady || isStreaming) return;

    const displayContent = [
      input.trim(),
      media.attachedImage ? `📎 ${media.attachedImage.name}` : '',
      media.audioBlob ? '🎙️ Audio recording' : '',
    ].filter(Boolean).join('\n');

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: displayContent,
      timestamp: Date.now(),
    };

    // Build multimodal content array for the API
    const userContentParts: unknown[] = [];
    if (input.trim()) userContentParts.push({ type: 'text', text: input.trim() });
    if (media.attachedImage) userContentParts.push({ type: 'image_url', image_url: { url: media.attachedImage.dataUrl } });
    if (media.audioBlob) {
      const audioBase64 = await media.blobToBase64(media.audioBlob);
      userContentParts.push({ type: 'input_audio', input_audio: { data: audioBase64, format: 'webm' } });
    }

    // Use string if text-only, multimodal array otherwise
    const apiContent = userContentParts.length === 1 && userContentParts[0] && (userContentParts[0] as any).type === 'text'
      ? input.trim()
      : userContentParts;

    setMessages(prev => [...prev, userMsg]);
    setInput('');
    media.clearMedia();
    setIsStreaming(true);

    const assistantId = crypto.randomUUID();
    const startTime = Date.now();

    /* Add empty assistant message for streaming */
    setMessages(prev => [...prev, {
      id: assistantId,
      role: 'assistant',
      content: '',
      model: selectedModel,
      timestamp: Date.now(),
    }]);

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const jwt = sessionData?.session?.access_token;
      if (!jwt) throw new Error('Session expired — please log in again');

      // 2-minute timeout for chat responses
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 120_000);

      const body: Record<string, unknown> = {
        model: selectedModel,
        messages: [
          ...messages.filter(m => m.role !== 'error').map(m => ({
            role: m.role,
            content: m.content,
          })),
          { role: 'user', content: apiContent },
        ],
        stream: true,
      };

      const response = await fetch(`${API_BASE}/v1/playground/chat/completions`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${jwt}`,
          'X-Key-Id': selectedKeyId,
        },
        body: JSON.stringify(body),
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorText = await response.text();
        let errorMsg = `HTTP ${response.status}`;
        try {
          const parsed = JSON.parse(errorText);
          errorMsg = parsed.error?.message || parsed.message || errorText;
        } catch {
          errorMsg = errorText || errorMsg;
        }
        throw new Error(errorMsg);
      }

      /* ── Stream SSE ── */
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let accumulated = '';
      let accumulatedReasoning = '';

      if (reader) {
        let leftover = '';
        let streamError = '';
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value, { stream: true });
          leftover += chunk;
          const lines = leftover.split('\n');
          leftover = lines.pop() || '';

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const data = line.slice(6).trim();
              if (data === '[DONE]') continue;

              try {
                const parsed = JSON.parse(data);
                if (parsed.error) {
                  streamError = typeof parsed.error === 'string'
                    ? parsed.error
                    : (parsed.error.message || parsed.detail || 'API returned an error');
                  continue;
                }
                const delta = parsed.choices?.[0]?.delta;
                if (delta?.reasoning_content) {
                  accumulatedReasoning += delta.reasoning_content;
                  setMessages(prev => prev.map(m =>
                    m.id === assistantId ? { ...m, reasoningContent: accumulatedReasoning } : m
                  ));
                }
                if (delta?.content) {
                  accumulated += delta.content;
                  // Parse for images on every update
                  const { text, images } = extractImagesFromContent(accumulated);
                  setMessages(prev => prev.map(m =>
                    m.id === assistantId
                      ? { ...m, content: text, images: images.length > 0 ? images : m.images }
                      : m
                  ));
                }
              } catch {
                /* skip malformed chunks */
              }
            }
          }
        }

        if (!accumulated && streamError) throw new Error(streamError);
        if (!accumulated) throw new Error('Empty response — the model returned no content. Try again or switch models.');

        // Final pass: parse any images from the complete content
        const final = extractImagesFromContent(accumulated);
        setMessages(prev => prev.map(m =>
          m.id === assistantId
            ? { ...m, content: final.text, images: final.images.length > 0 ? final.images : m.images }
            : m
        ));
      } else {
        throw new Error('No response stream available');
      }

      /* ── Update latency ── */
      const latency = Date.now() - startTime;
      setMessages(prev => prev.map(m =>
        m.id === assistantId ? { ...m, latency } : m
      ));

    } catch (err: any) {
      const errorMessage = err.name === 'AbortError'
        ? 'Request timed out after 2 minutes. Try again.'
        : (err.message || 'Request failed');
      setMessages(prev => prev.map(m =>
        m.id === assistantId
          ? { ...m, role: 'error' as const, content: errorMessage }
          : m
      ));
    } finally {
      setIsStreaming(false);
      inputRef.current?.focus();
    }
  }, [input, isReady, isStreaming, selectedKeyId, selectedModel, messages, media]);

  /* ════════════════════════════════════════════════════════════════ */
  /* ── RENDER ── */
  /* ════════════════════════════════════════════════════════════════ */

  return (
    <motion.div initial="initial" animate="animate" className="flex flex-col h-full min-h-0">
      {/* Header */}
      <motion.div variants={fadeUp} className="shrink-0 mb-4">
        <h1 className="text-2xl font-bold text-white tracking-tight">Playground</h1>
        <p className="text-sm text-zinc-400 mt-1">
          Test your API key with a live chat interface. Select a key and model to start.
        </p>
      </motion.div>

      {/* Config Bar */}
      <ConfigBar
        activeKeys={activeKeys}
        keysLoading={keysLoading}
        selectedKeyId={selectedKeyId}
        setSelectedKeyId={setSelectedKeyId}
        selectedModel={selectedModel}
        setSelectedModel={setSelectedModel}
        messagesCount={messages.length}
        clearChat={clearChat}
      />

      {/* Not Ready Warning */}
      {!isReady && (
        <motion.div variants={fadeUp} className="shrink-0 flex items-center gap-3 px-4 py-3 rounded-xl bg-amber-500/[0.06] border border-amber-500/15 mb-4">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <p className="text-xs text-amber-400/80">
            {activeKeys.length === 0
              ? <>No API keys found. <a href="/gateway/keys" className="underline text-amber-400 hover:text-amber-300">Create a key</a> to get started.</>
              : 'Select an API key above to start chatting.'
            }
          </p>
        </motion.div>
      )}

      {/* ─── Chat Area ─── */}
      <div className="flex-1 min-h-0 overflow-y-auto scrollbar-custom rounded-2xl border border-white/[0.04] bg-white/[0.01] mb-4">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#c5f04a]/10 to-purple-500/10 border border-white/[0.06] flex items-center justify-center mb-4">
              <Bot className="w-8 h-8 text-zinc-500" />
            </div>
            <h3 className="text-lg font-bold text-white mb-1">API Playground</h3>
            <p className="text-sm text-zinc-500 max-w-sm">
              Test your API key live. Messages are sent to <code className="text-[#c5f04a] text-xs">gateway.vyxelflow.com</code> using your selected model.
            </p>
          </div>
        ) : (
          <div className="p-4 space-y-4">
            <AnimatePresence initial={false}>
              {messages.map(msg => (
                <MessageBubble key={msg.id} msg={msg} />
              ))}
            </AnimatePresence>
            <div ref={chatEndRef} />
          </div>
        )}
      </div>

      {/* ─── Input Area ─── */}
      <ChatInput
        input={input}
        setInput={setInput}
        isReady={isReady}
        isStreaming={isStreaming}
        onSend={handleSend}
        attachedImage={media.attachedImage}
        setAttachedImage={media.setAttachedImage}
        audioBlob={media.audioBlob}
        setAudioBlob={media.setAudioBlob}
        isRecording={media.isRecording}
        toggleRecording={media.toggleRecording}
        fileInputRef={media.fileInputRef as React.RefObject<HTMLInputElement>}
        handleImageSelect={media.handleImageSelect}
        inputRef={inputRef as React.RefObject<HTMLTextAreaElement>}
      />
    </motion.div>
  );
};

export default ApiPlayground;
