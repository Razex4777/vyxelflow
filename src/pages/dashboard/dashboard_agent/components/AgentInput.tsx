/**
 * AgentInput — Message input with file upload, click-to-record voice, shift+enter, drag-drop
 *
 * Full-featured input bar: textarea with auto-resize, file picker button,
 * click-to-start mic with Siriwave spectrum visualizer, pause/resume, send, drag-and-drop.
 */

import { useState, useCallback, useRef, useMemo, useEffect, KeyboardEvent, memo } from 'react';
import { Send, Paperclip, Loader2, Square, PhoneOff, MicOff, Mic, X, Sparkles, ArrowUp, Reply } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { FilePreview } from './FilePreview';
import { VoiceRecorderInput } from './VoiceRecorderInput';
import { SkillSuggestions } from './SkillSuggestions';
import { LiveCallVisualizer } from './LiveCallVisualizer';
import Siriwave from 'react-siriwave';
import type { UploadedFile } from '../types';
import { FILE_UPLOAD_CONFIG } from '../types';
import type { LiveCallState, LiveCallActions } from '../hooks/useLiveCall';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import { useMessageQueue } from '../hooks/useMessageQueue';
import { MessageQueue } from './MessageQueue';
import { cn } from '../../../../utils/cn';
import { isRTLText } from '../../../../utils/rtl';
import { OWNER_INBOX_SEED_KEY } from '../context/owner-inbox-seed';
import { useMentions, stripMentionQuery, applyMentionKind, detectDirectiveAutoAttach, DIRECTIVE_ITEMS, MentionSuggestions, MentionChips, type MentionItem, type MentionKind } from '../mentions';
import { KB_REFERENCE_SEED_KEY } from '../context/kb-explain-bridge';
import { INBOX_ANALYSIS_SEED_KEY, AGENT_INBOX_ANALYSIS_EVENT, buildInboxAnalysisMessage, type InboxAnalysisDetail } from '../context/inbox-analysis-bridge';

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

interface SkillInfo {
  slug: string;
  name: string;
  description: string;
  category: string;
  icon?: string;
  color?: string;
  source: 'platform' | 'custom';
  isEnabled: boolean;
}

interface AgentInputProps {
  onSend: (text: string, files?: UploadedFile[], options?: { hideUserBubble?: boolean; resumeMessageId?: string }) => Promise<boolean>;
  isLoading: boolean;
  files: UploadedFile[];
  onAddFiles: (files: FileList | File[]) => void;
  onRemoveFile: (fileId: string) => void;
  onClearFiles: () => void;
  isProcessingFiles: boolean;
  fileError: string | null;
  fileInputRef: React.RefObject<HTMLInputElement>;
  openFilePicker: () => void;
  dragHandlers: {
    onDragOver: (e: React.DragEvent) => void;
    onDragLeave: (e: React.DragEvent) => void;
    onDrop: (e: React.DragEvent) => void;
  };
  isDragOver: boolean;
  stop?: () => void;
  isStreaming?: boolean;
  liveCallState?: LiveCallState;
  liveCallActions?: LiveCallActions;
  disabled?: boolean;
  onSkillSelect?: (skillSlug: string) => void;
  placeholder?: string;
}

export const AgentInput = memo(function AgentInputInner({
  onSend,
  isLoading,
  files,
  onAddFiles,
  onRemoveFile,
  isProcessingFiles,
  fileError,
  fileInputRef,
  openFilePicker,
  dragHandlers,
  isDragOver,
  stop,
  isStreaming,
  liveCallState,
  liveCallActions,
  disabled,
  onSkillSelect,
  placeholder,
}: AgentInputProps) {
  const [input, setInput] = useState('');
  const [slashMode, setSlashMode] = useState<{
    active: boolean;
    filterText: string;
  }>({ active: false, filterText: '' });
  const [selectedSkill, setSelectedSkill] = useState<SkillInfo | null>(null);
  const [skillNotFound, setSkillNotFound] = useState(false);
  const [attachmentQueueHint, setAttachmentQueueHint] = useState(false);
  const attachmentQueueHintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // ── @-mention state machine — popover, chips, send-time context resolution ──
  const mentions = useMentions();
  // Quote/reply target — set when the user clicks "Reply" on a past message.
  const [replyTo, setReplyTo] = useState<{ snippet: string; role: string } | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const suggestionRef = useRef<HTMLDivElement>(null);
  // Always-fresh onSend so the KB auto-send effect (mounted once) never fires a
  // stale closure.
  const onSendRef = useRef(onSend);
  onSendRef.current = onSend;

  const showAttachmentQueueHint = useCallback(() => {
    setAttachmentQueueHint(true);
    if (attachmentQueueHintTimerRef.current) clearTimeout(attachmentQueueHintTimerRef.current);
    attachmentQueueHintTimerRef.current = setTimeout(() => setAttachmentQueueHint(false), 2500);
  }, []);

  useEffect(() => () => {
    if (attachmentQueueHintTimerRef.current) clearTimeout(attachmentQueueHintTimerRef.current);
  }, []);

  // ── Message queue — sends captured while the agent is busy ──
  // Auto-dispatches one per turn (in order) once the agent goes idle; held
  // while the composer is hard-disabled (token limit / Director run).
  const messageQueue = useMessageQueue({
    isBusy: isLoading || !!isStreaming,
    paused: !!disabled,
    dispatch: (text) => {
      if (isLoading || isStreaming || disabled) return false;
      void onSendRef.current(text);
      return true;
    },
  });

  // ── Listen for "reply to message" events from MessageBubble ──
  // Sets a quote chip above the textarea and focuses it. On send we prepend a
  // short "Replying to …" block so the model knows which prior turn the user
  // is responding to. Mirrors the codebase's window-event bus pattern.
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ snippet?: string; role?: string }>).detail;
      if (!detail?.snippet) return;
      setReplyTo({ snippet: detail.snippet, role: detail.role || 'assistant' });
      requestAnimationFrame(() => textareaRef.current?.focus());
    };
    window.addEventListener('agent:reply-to-message', handler);
    return () => window.removeEventListener('agent:reply-to-message', handler);
  }, []);

  // ── Knowledge-Base "Explain" bridge ──
  // The KB "Explain" button opens this shared sidebar and hands us a question.
  // We auto-send a message that carries a structured `> Reference · Knowledge
  // Base (…)` block (MessageBubble renders it as a branded card) followed by a
  // guidance ask. Two delivery paths so neither the "already open" nor the
  // "just opened / freshly mounted" case is missed:
  //   • sessionStorage seed read on mount (panel mounts after opening)
  //   • live `agent:kb-reference` event (panel already mounted)
  useEffect(() => {
    const sendExplain = (d: { question?: string; category?: string; hint?: string }) => {
      if (!d?.question) return;
      const category = d.category || 'General';
      const refLines = [
        `> Reference · Knowledge Base (${category}): "${d.question}"`,
        d.hint ? `> Hint: ${d.hint}` : '',
      ].filter(Boolean).join('\n');
      const message =
        `${refLines}\n\nExplain what this knowledge-base question means, why it matters for my AI chatbot, and how to answer it well. Keep it simple and actionable.`;
      // Defer a frame so the freshly-mounted panel/session is ready to send.
      requestAnimationFrame(() => onSendRef.current(message));
    };

    // Path 1 — seed left by a click that opened the (then-closed) sidebar.
    try {
      const raw = sessionStorage.getItem(KB_REFERENCE_SEED_KEY);
      if (raw) {
        sessionStorage.removeItem(KB_REFERENCE_SEED_KEY);
        sendExplain(JSON.parse(raw));
      }
    } catch { /* ignore malformed seed */ }

    // Path 2 — live event for when the sidebar is already open.
    const handler = (e: Event) => {
      // Consume any seed too so it can't double-send on a later remount.
      try { sessionStorage.removeItem(KB_REFERENCE_SEED_KEY); } catch { /* ignore */ }
      sendExplain((e as CustomEvent<{ question?: string; category?: string; hint?: string }>).detail);
    };
    window.addEventListener('agent:kb-reference', handler);
    return () => window.removeEventListener('agent:kb-reference', handler);
  }, []);

  // ── Inbox "Analyse with Vyxel" bridge ──
  // The Inbox "Analyse" button opens this shared sidebar and hands us the full
  // conversation context. We auto-send a structured message carrying a
  // `> Reference · Inbox` block with the transcript, customer profile, and
  // stats so the agent can analyse the conversation. Two delivery paths:
  //   • sessionStorage seed read on mount (panel mounts after opening)
  //   • live `agent:inbox-analysis` event (panel already mounted)
  useEffect(() => {
    const sendAnalysis = (d: InboxAnalysisDetail | null) => {
      if (!d) return;
      const message = buildInboxAnalysisMessage(d);
      requestAnimationFrame(() => onSendRef.current(message));
    };

    // Path 1 — seed left by a click that opened the (then-closed) sidebar.
    try {
      const raw = sessionStorage.getItem(INBOX_ANALYSIS_SEED_KEY);
      if (raw) {
        sessionStorage.removeItem(INBOX_ANALYSIS_SEED_KEY);
        sendAnalysis(JSON.parse(raw) as InboxAnalysisDetail);
      }
    } catch { /* ignore malformed seed */ }

    // Path 2 — live event for when the sidebar is already open.
    const handler = (e: Event) => {
      try { sessionStorage.removeItem(INBOX_ANALYSIS_SEED_KEY); } catch { /* ignore */ }
      sendAnalysis((e as CustomEvent<InboxAnalysisDetail>).detail);
    };
    window.addEventListener(AGENT_INBOX_ANALYSIS_EVENT, handler);
    return () => window.removeEventListener(AGENT_INBOX_ANALYSIS_EVENT, handler);
  }, []);

  // ── Listen for "resume interrupted" events from MessageBubble ──
  // When a turn was killed mid-stream by a page refresh, the bubble offers a
  // "Resume" button carrying a context-aware resume instruction. We send it
  // silently (hideUserBubble) so no new user message appears in the chat —
  // the agent just continues the interrupted turn in place.
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ text?: string; messageId?: string }>).detail;
      const text = detail?.text?.trim();
      if (!text || isLoading) return;
      onSend(text, undefined, { hideUserBubble: true, resumeMessageId: detail?.messageId });
    };
    window.addEventListener('agent:resume-interrupted', handler);
    return () => window.removeEventListener('agent:resume-interrupted', handler);
  }, [onSend, isLoading]);

  // ── Owner-Inbox "Ask Agent" seed ──
  // When the owner clicks "Ask Agent" on a ticket, the Owner Inbox stashes the
  // case in sessionStorage and routes here. We prefill the composer (not
  // auto-send) so the owner reviews/edits before the agent answers the customer.
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(OWNER_INBOX_SEED_KEY);
      if (!raw) return;
      sessionStorage.removeItem(OWNER_INBOX_SEED_KEY);
      const seed = JSON.parse(raw) as { prompt?: string };
      if (!seed?.prompt) return;
      setInput(seed.prompt);
      requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (el) {
          el.focus();
          el.style.height = '40px';
          el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
        }
      });
    } catch {
      /* ignore malformed seed */
    }
  }, []);

  // ── Load skills from Supabase directly ──
  const [skills, setSkills] = useState<SkillInfo[]>([]);

  useEffect(() => {
    const loadSkills = async () => {
      try {
        const { fetchAllAgentSkills, fetchUserActiveSkills, fetchUserCustomSkills } = 
          await import('../../../../supabase/agent_skills');
        
        const [platformSkills, activeSkills, customSkills] = await Promise.all([
          fetchAllAgentSkills(),
          fetchUserActiveSkills(),
          fetchUserCustomSkills(),
        ]);
        
        const activeSlugs = new Set(activeSkills.map(s => s.slug));
        
        const result: SkillInfo[] = [];
        
        // Platform skills
        for (const skill of platformSkills) {
          result.push({
            slug: skill.skill_slug,
            name: skill.display_name,
            description: skill.description || '',
            category: skill.category,
            icon: skill.ui_metadata?.icon,
            color: skill.ui_metadata?.color,
            source: 'platform',
            isEnabled: activeSlugs.has(skill.skill_slug),
          });
        }
        
        // Custom skills
        for (const skill of customSkills) {
          result.push({
            slug: skill.id,
            name: skill.name,
            description: skill.description || '',
            category: skill.category || 'Custom',
            source: 'custom',
            isEnabled: activeSlugs.has(skill.id),
          });
        }
        
        setSkills(result);
      } catch (e) {
        console.error('[AgentInput] Failed to load skills:', e);
      }
    };
    
    loadSkills();
  }, []);

  // Close slash mode handler
  const closeSlashMode = useCallback(() => {
    setSlashMode({ active: false, filterText: '' });
    setSkillNotFound(false);
  }, []);

  // ── Hold-to-record Voice Recorder ──
  // onSendVoice is called with the raw audio blob (base64) after release.
  // We wrap it as a synthetic UploadedFile so the existing AI pipeline
  // handles it as inline audio data — the AI transcribes + responds natively.
  const handleVoiceSend = useCallback((audioBase64: string, mimeType: string) => {
    if (!audioBase64) return;

    // Build a synthetic File/UploadedFile from the base64 audio
    const ext = mimeType.includes('ogg') ? 'ogg' : mimeType.includes('mp4') ? 'mp4' : 'webm';
    
    try {
      const byteChars = atob(audioBase64);
      const bytes = new Uint8Array(byteChars.length);
      for (let i = 0; i < byteChars.length; i++) bytes[i] = byteChars.charCodeAt(i);
      const blob = new Blob([bytes], { type: mimeType });
      const file = new File([blob], `voice-${Date.now()}.${ext}`, { type: mimeType });

      const uploadedFile = {
        id: crypto.randomUUID(),
        file,
        type: 'document' as const, // treated as inline data, not a preview
        previewUrl: '',
        base64: audioBase64,
        mimeType,
      };
      onSend("[User_VOICE] This is a voice message from the user. Respond naturally directly to the user's intent. DO NOT transcribe the message or mention that it is a voice recording. Just act as if the user typed their message.", [uploadedFile]);
    } catch (err) {
      console.error('[handleVoiceSend] Failed to decode audio base64:', err);
      return;
    }
  }, [onSend]);

  const voiceRecorder = useVoiceRecorder({
    onSendVoice: handleVoiceSend,
    minDurationMs: 500,
  });

  // True while the input area should be occupied by the voice recorder UI
  const isRecordingActive =
    voiceRecorder.state === 'recording' ||
    voiceRecorder.state === 'paused' ||
    voiceRecorder.state === 'processing';

  // RTL detection
  const inputIsRTL = useMemo(() => isRTLText(input), [input]);

  const handleSend = useCallback(() => {
    const trimmed = input.trim();
    const busy = isLoading || !!isStreaming;
    if (!trimmed && files.length === 0) return;
    if (busy && files.length > 0) {
      showAttachmentQueueHint();
      return;
    }
    // While busy, sends are QUEUED instead of dropped — text only (attachments
    // can't be held in the queue, so file sends still wait for idle).
    if (busy && !trimmed) return;

    // Prepend a quote block when replying to a prior message, so the model has
    // explicit context for which turn the user is responding to.
    const withReply = replyTo
      ? `> Replying to your earlier message: "${replyTo.snippet}"\n\n${trimmed}`.trim()
      : trimmed;

    // Use selected skill or default
    const textToSend = selectedSkill ? `/${selectedSkill.slug} ${withReply}`.trim() : withReply;
    const filesToSend = files.length > 0 ? files : undefined;
    const mentionItems = mentions.selectedMentions;

    // Clear the composer optimistically — mention context resolution is async
    // (cached rows + at most one transcript fetch) but the UI resets instantly.
    setInput('');
    setSelectedSkill(null);
    setReplyTo(null);
    mentions.clearMentions();
    mentions.closeMentions();
    closeSlashMode();

    // Busy → queue for auto-dispatch when the turn ends; idle → send now.
    const deliver = busy
      ? (finalText: string) => messageQueue.enqueue(finalText)
      : (finalText: string) => onSend(finalText, filesToSend);

    if (mentionItems.length > 0) {
      // Wrap the text in the mention wire format (chip header + hidden context).
      void mentions
        .buildMessageWithMentions(textToSend, mentionItems)
        .then(deliver);
    } else {
      deliver(textToSend);
    }

    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      requestAnimationFrame(() => textareaRef.current?.focus());
    }
  }, [input, files, isLoading, isStreaming, onSend, closeSlashMode, selectedSkill, replyTo, mentions, messageQueue, showAttachmentQueueHint]);

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Handle @-mention popover — navigation/selection lives in the popover's
    // window keydown listener; here we only stop the textarea from also
    // acting on those keys (Enter must not send while picking a mention).
    if (mentions.mentionQuery !== null) {
      if (['ArrowDown', 'ArrowUp', 'Enter', 'Escape'].includes(e.key) && !e.shiftKey) {
        e.preventDefault();
        return;
      }
    }

    // Handle slash mode
    if (slashMode.active) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeSlashMode();
        return;
      }
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        // Try to find matching skill
        const lowerFilter = slashMode.filterText.toLowerCase();
        const matchingSkill = skills.find(
          s => s.isEnabled && s.name.toLowerCase().includes(lowerFilter)
        );
        if (matchingSkill) {
          handleSkillSelect(matchingSkill.slug);
        } else {
          // Show skill not found
          setSkillNotFound(true);
          setTimeout(() => {
            setSkillNotFound(false);
            closeSlashMode();
          }, 1000);
        }
        return;
      }
      return;
    }

    // Normal mode
    if (e.key === 'Backspace' && input === '' && mentions.selectedMentions.length > 0) {
      mentions.removeMention(mentions.selectedMentions[mentions.selectedMentions.length - 1]);
    } else if (e.key === 'Backspace' && input === '' && selectedSkill) {
      setSelectedSkill(null);
    } else if (e.key === 'Backspace' && input === '' && replyTo) {
      setReplyTo(null);
    } else if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleInput = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newValue = e.target.value;
    setInput(newValue);
    
    // Check for "/" prefix to activate slash mode (only if no space is typed)
    const slashMatch = newValue.match(/^\/([^\s]*)$/);
    if (slashMatch) {
      setSlashMode({ active: true, filterText: slashMatch[1] });
    } else if (slashMode.active) {
      // Exit slash mode if input no longer matches ^/[^\s]*$ (e.g. contains space)
      closeSlashMode();
    }

    // Directive mentions (e.g. "@websearch ") attach the instant the token is
    // finished — no picker stage — and the remaining text stays as the message.
    const directive = detectDirectiveAutoAttach(newValue);
    if (directive) {
      mentions.addMention(directive.item);
      setInput(directive.nextText);
      mentions.closeMentions();
    } else {
      // Check for a trailing "@query" token to open/filter/close the mention popover
      mentions.syncWithInput(newValue);
    }

    const el = e.target;
    requestAnimationFrame(() => {
      if (el) {
        el.style.height = '40px';
        el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
      }
    });
  }, [slashMode.active, closeSlashMode, mentions.syncWithInput]);

  // ── Mention picked from the popover — chip in, "@kind:query" text out ──
  const handleMentionSelect = useCallback((item: MentionItem) => {
    mentions.addMention(item);
    setInput((prev) => stripMentionQuery(prev));
    setTimeout(() => textareaRef.current?.focus(), 0);
  }, [mentions]);

  // ── Category picked in stage 1 — rewrite the trailing "@query" to "@kind:" ──
  // setInput alone doesn't fire handleInput, so sync the popover state manually.
  const handleMentionKindSelect = useCallback((kind: MentionKind) => {
    // Directive kinds (e.g. Web Search) have no scoped stage — attach the
    // single fixed item now and strip the trailing "@token", same as picking
    // an entity item. This is why "@websearch" doesn't dead-end in the picker.
    const directiveItem = DIRECTIVE_ITEMS[kind];
    if (directiveItem) {
      mentions.addMention(directiveItem);
      setInput((prev) => stripMentionQuery(prev));
      setTimeout(() => textareaRef.current?.focus(), 0);
      return;
    }
    setInput((prev) => {
      const next = applyMentionKind(prev, kind);
      mentions.syncWithInput(next);
      return next;
    });
    setTimeout(() => textareaRef.current?.focus(), 0);
  }, [mentions]);

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onAddFiles(e.target.files);
      e.target.value = '';
    }
  };

  const handlePaste = useCallback((e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;

    const pastedFiles: File[] = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.kind === 'file') {
        const file = item.getAsFile();
        if (file) {
          const isValidType = FILE_UPLOAD_CONFIG.acceptedTypes.some(type => {
            if (type.endsWith('/*')) return file.type.startsWith(type.slice(0, -2));
            return file.type === type;
          });
          if (isValidType) pastedFiles.push(file);
        }
      }
    }

    if (disabled || pastedFiles.length > 0) {
      e.preventDefault();
      if (!disabled) onAddFiles(pastedFiles);
    }
  }, [onAddFiles, disabled]);

  // ── Mic button click handler ──

  const handleMicClick = useCallback(() => {
    if (voiceRecorder.state === 'idle') {
      voiceRecorder.startRecording();
    } else {
      voiceRecorder.cancelRecording();
    }
  }, [voiceRecorder]);

  // While busy, typing enables the send button in QUEUE mode (text only);
  // an empty composer shows the abort button instead (see button row below).
  const agentBusy = isLoading || !!isStreaming;
  const canSend = !disabled && !isRecordingActive && (
    agentBusy
      ? input.trim().length > 0 && files.length === 0
      : (input.trim().length > 0 || files.length > 0)
  );
  const isLiveCallActive = liveCallState && (liveCallState.status === 'active' || liveCallState.status === 'connecting');

  // Close slash mode when clicking outside
  useEffect(() => {
    if (!slashMode.active) return;
    
    const handleClickOutside = (e: MouseEvent) => {
      if (suggestionRef.current && !suggestionRef.current.contains(e.target as Node)) {
        // Check if click is outside textarea
        const textarea = textareaRef.current;
        if (textarea && !textarea.contains(e.target as Node)) {
          closeSlashMode();
        }
      }
    };
    
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [slashMode.active, closeSlashMode]);

  // Close mention popover when clicking outside (same pattern as slash mode)
  useEffect(() => {
    if (mentions.mentionQuery === null) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (suggestionRef.current && !suggestionRef.current.contains(e.target as Node)) {
        const textarea = textareaRef.current;
        if (textarea && !textarea.contains(e.target as Node)) {
          mentions.closeMentions();
        }
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [mentions.mentionQuery, mentions.closeMentions]);

  // Handle skill selection
  const handleSkillSelect = useCallback((slug: string) => {
    const skill = skills.find(s => s.slug === slug);
    if (skill) {
      setSelectedSkill(skill);
      // Remove the slash command part from the input
      const newInput = input.replace(/^\/[^\s]*/, '');
      setInput(newInput);
      closeSlashMode();
      onSkillSelect?.(slug);
      setTimeout(() => textareaRef.current?.focus(), 0);
    }
  }, [input, skills, closeSlashMode, onSkillSelect]);

  return (
    <div
      {...dragHandlers}
      className={cn(
        'border-t border-white/[0.08] flex-shrink-0 transition-colors',
        isDragOver && 'bg-blue-600/[0.06] border-blue-500/30'
      )}
    >
      {isDragOver && (
        <div className="px-4 pt-2 pb-1">
          <div className="text-xs text-blue-400 text-center py-1">Drop files here</div>
        </div>
      )}

      <FilePreview files={files} onRemove={onRemoveFile} isProcessing={isProcessingFiles} />

      {fileError && (
        <div className="px-4 pb-1">
          <div className="text-[11px] text-red-400">{fileError}</div>
        </div>
      )}

      {attachmentQueueHint && (
        <div className="px-4 pb-1" role="status">
          <div className="text-[11px] text-amber-300">Attachments can’t be queued while Vyxel is working. Please wait for this response to finish.</div>
        </div>
      )}

      {/* Queued messages — captured while the agent is busy, sent in order */}
      <MessageQueue
        queue={messageQueue.queue}
        onReorder={messageQueue.reorder}
        onUpdate={messageQueue.update}
        onRemove={messageQueue.remove}
        onClear={messageQueue.clear}
      />

      {/* Reply / quote chip — shows which message the next send replies to */}
      <AnimatePresence>
        {replyTo && (
          <motion.div
            key="reply-chip"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="px-3 pt-2 overflow-hidden"
          >
            <div className="flex items-center gap-2 rounded-lg bg-white/[0.04] border border-white/[0.08] border-l-2 border-l-[#c8f534]/60 px-2.5 py-1.5">
              <Reply className="w-3.5 h-3.5 text-[#c8f534]/80 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  Replying to {replyTo.role === 'user' ? 'your message' : 'Vyxel'}
                </div>
                <div className="text-[12px] text-zinc-300 truncate" dir={isRTLText(replyTo.snippet) ? 'rtl' : 'ltr'}>
                  {replyTo.snippet}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReplyTo(null)}
                className="shrink-0 p-1 rounded-md text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] transition-colors"
                aria-label="Cancel reply"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Input row */}
      <div className="p-3 flex items-end gap-2">
        {/* File picker */}
        {!isLiveCallActive && !isRecordingActive && (
          <button
            type="button"
            onClick={openFilePicker}
            disabled={disabled || isLoading || files.length >= FILE_UPLOAD_CONFIG.maxFilesPerMessage}
            className={cn(
              'h-10 w-10 rounded-xl flex items-center justify-center flex-shrink-0 relative group',
              'bg-white/[0.03] border border-white/[0.08] text-zinc-400',
              'hover:bg-gradient-to-b hover:from-white/[0.12] hover:to-white/[0.05] hover:border-white/[0.2] hover:text-white hover:shadow-[0_0_15px_rgba(255,255,255,0.1)]',
              'transition-all duration-300',
              'disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-white/[0.03] disabled:hover:border-white/[0.08] disabled:hover:shadow-none'
            )}
            aria-label="Attach files"
          >
            <Paperclip className="w-4 h-4" />
            <span className="kb-tooltip kb-tooltip-top">Attach files</span>
          </button>
        )}

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={FILE_UPLOAD_CONFIG.acceptedTypes.join(',')}
          onChange={handleFileInputChange}
          className="hidden"
          aria-hidden="true"
        />

        {/* Main content area */}
        <AnimatePresence mode="wait">
          {isLiveCallActive ? (
            <motion.div
              key="live-call-active"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.2 }}
              className={cn(
                "flex-1 min-h-[56px] rounded-xl px-4 py-1 flex items-center justify-between",
                "bg-blue-900/10 border border-blue-500/20 shadow-[0_0_20px_rgba(59,130,246,0.15)] relative overflow-hidden"
              )}
            >
              {liveCallState.status === 'connecting' ? (
                <div className="flex items-center gap-3 text-blue-400 text-sm font-medium relative z-10">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Connecting Voice...
                </div>
              ) : (
                <div className="flex items-center gap-2 w-full h-full">
                  <div className="flex-1 w-full h-full flex items-center justify-center relative -my-4 sm:-my-6 pointer-events-none">
                    <LiveCallVisualizer
                      inputLevel={liveCallState.audioLevel}
                      outputLevel={liveCallState.outputLevel}
                      isActive={true}
                      isMuted={liveCallState.isMuted}
                    />
                  </div>
                  <div className="text-[11px] font-mono text-blue-400 font-medium whitespace-nowrap min-w-[40px] text-right tracking-wider relative z-10 bg-[#1a1a1d]/60 px-2 py-1 rounded backdrop-blur-sm">
                    {formatDuration(liveCallState.duration)}
                  </div>
                </div>
              )}
            </motion.div>
          ) : isRecordingActive ? (
            /* Voice recorder inline UI — replaces textarea while recording/paused/processing */
            <motion.div
              key="voice-recorder-inline"
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.18 }}
              className="flex-1 min-h-[40px] rounded-xl px-3 flex items-center bg-white/[0.03] border border-blue-500/20 overflow-hidden"
            >
              <VoiceRecorderInput
                state={voiceRecorder.state}
                audioLevel={voiceRecorder.audioLevel}
                duration={voiceRecorder.duration}
                error={voiceRecorder.error}
                onSend={voiceRecorder.stopRecording}
                onPause={voiceRecorder.pauseRecording}
                onResume={voiceRecorder.resumeRecording}
                onCancel={voiceRecorder.cancelRecording}
              />
            </motion.div>
          ) : (
            <motion.div
              key="text-input-container"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex-1 flex flex-col relative min-w-0"
              ref={suggestionRef}
            >
              <div 
                onClick={() => !disabled && textareaRef.current?.focus()}
                data-message-queue-focus-fallback
                tabIndex={-1}
                className={cn(
                  "flex-1 flex flex-wrap items-center min-h-[40px] rounded-xl px-1 py-1 cursor-text transition-all duration-200",
                  "bg-white/[0.04] border border-white/[0.08]",
                  slashMode.active 
                    ? 'border-blue-500/40 ring-2 ring-blue-500/20' 
                    : 'focus-within:bg-white/[0.06] focus-within:border-white/[0.12]',
                  inputIsRTL && 'agent-input-rtl',
                  disabled && 'cursor-not-allowed opacity-40'
                )}
              >
                <AnimatePresence>
                  {selectedSkill && (
                    <motion.div 
                      key="selected-skill"
                      initial={{ opacity: 0, scale: 0.9, width: 0 }}
                      animate={{ opacity: 1, scale: 1, width: 'auto' }}
                      exit={{ opacity: 0, scale: 0.9, width: 0 }}
                      className="flex items-center gap-1.5 px-2 py-0.5 ml-1 mt-1 mb-1 rounded bg-zinc-800 border border-zinc-700/50 text-zinc-300 text-xs font-medium select-none whitespace-nowrap overflow-hidden"
                    >
                      <Sparkles className="w-3 h-3 text-zinc-400 shrink-0" />
                      <span>{selectedSkill.name}</span>
                      <button 
                        onClick={(e) => { e.stopPropagation(); setSelectedSkill(null); }}
                        className="ml-0.5 text-zinc-500 hover:text-zinc-300 transition-colors shrink-0"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
                {/* @-mention chips — attached references for this message */}
                <MentionChips mentions={mentions.selectedMentions} onRemove={mentions.removeMention} />
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={handleInput}
                  onKeyDown={handleKeyDown}
                  onPaste={handlePaste}
                  disabled={disabled}
                  placeholder={placeholder || (disabled ? "Token limit reached..." : slashMode.active ? "Type to filter skills..." : mentions.mentionQuery !== null ? "Search conversations, knowledge, posts…" : "Ask your executive manager...")}
                  rows={1}
                  dir={inputIsRTL ? 'rtl' : 'ltr'}
                  className={cn(
                    'flex-1 min-w-[100px] bg-transparent border-none outline-none resize-none px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 scrollbar-thin self-center',
                    disabled && 'cursor-not-allowed'
                  )}
                  style={{ minHeight: '36px', maxHeight: '120px' }}
                />
              </div>
              {/* Skill Suggestions Dropdown */}
              {slashMode.active && (
                <SkillSuggestions
                  skills={skills}
                  filterText={skillNotFound ? '' : slashMode.filterText}
                  onSelect={handleSkillSelect}
                  onClose={closeSlashMode}
                />
              )}
              {/* @-Mention Suggestions Dropdown */}
              {mentions.mentionQuery !== null && !slashMode.active && (
                <MentionSuggestions
                  trigger={mentions.mentionQuery}
                  items={mentions.items}
                  isLoading={mentions.isLoadingItems}
                  onSelect={handleMentionSelect}
                  onSelectKind={handleMentionKindSelect}
                  onClose={mentions.closeMentions}
                />
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Right-side buttons */}
        {isLiveCallActive ? (
          <div className="flex items-center gap-2">
            {liveCallState.status === 'active' && (
              <button
                type="button"
                onClick={liveCallActions?.toggleMute}
                className={cn(
                  'h-10 w-10 rounded-xl flex items-center justify-center flex-shrink-0 transition-all duration-200',
                  liveCallState.isMuted
                    ? 'bg-red-500/20 border border-red-500/40 text-red-400 hover:bg-red-500/30'
                    : 'bg-white/[0.08] border border-white/[0.12] text-zinc-300 hover:bg-white/[0.12]',
                )}
                aria-label={liveCallState.isMuted ? 'Unmute' : 'Mute'}
              >
                {liveCallState.isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
            )}
            <button
              type="button"
              onClick={liveCallActions?.endCall}
              className="h-10 w-10 rounded-xl flex items-center justify-center flex-shrink-0 bg-red-600 hover:bg-red-500 text-white transition-colors"
              aria-label="End call"
            >
              <PhoneOff className="w-4 h-4" />
            </button>
          </div>
        ) : isStreaming && stop && !isRecordingActive && input.trim().length === 0 ? (
          // Stop must ALWAYS be reachable while streaming — even when the
          // composer is otherwise disabled (e.g. a Director run) so there's
          // always a way to cancel an active/stuck stream. The moment the
          // user TYPES, this swaps to the send button in queue mode (their
          // message queues for the next turn); clearing the text brings
          // the abort button back.
          <button
            type="button"
            onClick={stop}
            className={cn(
              'h-10 w-10 rounded-xl flex items-center justify-center flex-shrink-0 relative group',
              'bg-gradient-to-br from-red-500/10 to-rose-600/10 border border-red-500/30 text-red-400',
              'hover:from-red-500/30 hover:to-rose-600/30 hover:border-red-400/50 hover:text-red-200 hover:shadow-[0_0_20px_rgba(225,29,72,0.3)]',
              'transition-all duration-300 hover:scale-105 active:scale-95',
            )}
            aria-label="Stop generating"
          >
            <Square className="w-3.5 h-3.5" />
            <span className="kb-tooltip kb-tooltip-top">Stop generating</span>
          </button>
        ) : (
          <div className="flex items-center gap-1.5">
            {/* Mic button — click to start, hidden while recording active (controls are inline) */}
            {voiceRecorder.isSupported && !isRecordingActive && (
              <motion.button
                type="button"
                onClick={handleMicClick}
                disabled={isLoading || disabled}
                className={cn(
                  'h-10 w-10 rounded-xl flex items-center justify-center flex-shrink-0 relative group',
                  'bg-white/[0.03] border border-white/[0.08] text-zinc-400',
                  'hover:bg-gradient-to-br hover:from-cyan-500/20 hover:to-blue-600/20 hover:border-cyan-500/40 hover:text-cyan-300 hover:shadow-[0_0_20px_rgba(6,182,212,0.25)]',
                  'transition-all duration-300',
                  'disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-white/[0.03] disabled:hover:border-white/[0.08] disabled:hover:shadow-none'
                )}
                whileTap={{ scale: 0.9 }}
                aria-label="Record voice message"
              >
                <Mic className="w-4 h-4" />
                <span className="kb-tooltip kb-tooltip-top">Record voice</span>
              </motion.button>
            )}

            {/* Send button — hidden while recording active */}
            {!isRecordingActive && (
              <button
                type="button"
                onClick={handleSend}
                disabled={!canSend || disabled}
                className={cn(
                  'h-10 w-10 rounded-xl flex items-center justify-center flex-shrink-0 relative group',
                  'transition-all duration-300',
                  canSend && !disabled
                    ? 'bg-gradient-to-br from-[#c8f534] to-[#dcfc4b] text-zinc-950 shadow-[0_0_20px_rgba(200,245,52,0.25)] hover:shadow-[0_0_30px_rgba(200,245,52,0.4)] hover:-translate-y-0.5 active:scale-95 active:translate-y-0'
                    : 'bg-white/[0.02] border border-white/[0.05] text-zinc-600 cursor-not-allowed'
                )}
                aria-label={agentBusy && canSend ? 'Queue message' : 'Send message'}
              >
                {isLoading && !canSend ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ArrowUp className="w-5 h-5" strokeWidth={2.5} />
                )}
                <span className="kb-tooltip kb-tooltip-top">
                  {agentBusy && canSend ? 'Queue message' : 'Send message'}
                </span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
});
