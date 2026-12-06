import { useState, useRef, useCallback, useEffect } from 'react';
import EmojiPicker, { EmojiStyle, Theme } from 'emoji-picker-react';
import { Send, Smile, Image as ImageIcon, Video, Mic, X, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import SiriWave from 'react-siriwave';

interface MessageInputProps {
    onSend: (text: string, mediaType?: 'image' | 'video' | 'audio', mediaBase64?: string, mimeType?: string) => Promise<boolean>;
    isSending: boolean;
    disabled?: boolean;
    placeholder?: string;
}

export default function MessageInput({ onSend, isSending, disabled, placeholder }: MessageInputProps) {
    const [text, setText] = useState('');
    const [showEmoji, setShowEmoji] = useState(false);
    const [imagePreview, setImagePreview] = useState<{ base64: string; name: string; size: number } | null>(null);
    const [videoPreview, setVideoPreview] = useState<{ base64: string; name: string; size: number } | null>(null);
    const [audioPreview, setAudioPreview] = useState<{ base64: string; duration: number } | null>(null);
    const [isRecording, setIsRecording] = useState(false);
    const [recordTime, setRecordTime] = useState(0);

    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const imageInputRef = useRef<HTMLInputElement>(null);
    const videoInputRef = useRef<HTMLInputElement>(null);
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const audioChunksRef = useRef<Blob[]>([]);
    const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const emojiPickerRef = useRef<HTMLDivElement>(null);

    // Auto-resize textarea
    useEffect(() => {
        const el = textareaRef.current;
        if (!el) return;
        el.style.height = 'auto';
        el.style.height = Math.min(el.scrollHeight, 6 * 24) + 'px';
    }, [text]);

    // Close emoji on outside click
    useEffect(() => {
        if (!showEmoji) return;
        const handler = (e: MouseEvent) => {
            if (emojiPickerRef.current && !emojiPickerRef.current.contains(e.target as Node)) {
                setShowEmoji(false);
            }
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, [showEmoji]);

    // Cleanup recording on unmount
    useEffect(() => {
        return () => {
            if (recordTimerRef.current) clearInterval(recordTimerRef.current);
            if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
                mediaRecorderRef.current.stop();
            }
        };
    }, []);

    const canSend = (!disabled && !isSending && (text.trim() || imagePreview || videoPreview || audioPreview));

    const handleSend = useCallback(async () => {
        if (!canSend) return;
        try {
            if (imagePreview) {
                await onSend(text, 'image', imagePreview.base64, imagePreview.name);
            } else if (videoPreview) {
                await onSend(text, 'video', videoPreview.base64, videoPreview.name);
            } else if (audioPreview) {
                await onSend(text, 'audio', audioPreview.base64, 'audio/webm');
            } else {
                await onSend(text);
            }
            setText('');
            setImagePreview(null);
            setVideoPreview(null);
            setAudioPreview(null);
        } catch { /* error handled by parent */ }
    }, [canSend, text, imagePreview, videoPreview, audioPreview, onSend]);

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };

    const handleEmojiSelect = (emojiData: { emoji: string }) => {
        const el = textareaRef.current;
        if (!el) {
            setText(prev => prev + emojiData.emoji);
            return;
        }
        const start = el.selectionStart;
        const end = el.selectionEnd;
        const newText = text.slice(0, start) + emojiData.emoji + text.slice(end);
        setText(newText);
        requestAnimationFrame(() => {
            el.focus();
            el.setSelectionRange(start + emojiData.emoji.length, start + emojiData.emoji.length);
        });
    };

    const fileToBase64 = (file: File): Promise<string> => {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
                const result = reader.result as string;
                resolve(result.split(',')[1]);
            };
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
    };

    const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (file.size > 25 * 1024 * 1024) { alert('Image must be under 25MB'); return; }
        const base64 = await fileToBase64(file);
        setImagePreview({ base64, name: file.type, size: file.size });
        e.target.value = '';
    };

    const handleVideoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (file.size > 25 * 1024 * 1024) { alert('Video must be under 25MB'); return; }
        const base64 = await fileToBase64(file);
        setVideoPreview({ base64, name: file.type, size: file.size });
        e.target.value = '';
    };

    const startRecording = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const recorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });
            mediaRecorderRef.current = recorder;
            audioChunksRef.current = [];

            recorder.ondataavailable = (e) => {
                if (e.data.size > 0) audioChunksRef.current.push(e.data);
            };
            recorder.onstop = async () => {
                const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
                const reader = new FileReader();
                reader.onload = () => {
                    const result = reader.result as string;
                    const base64 = result.split(',')[1];
                    setAudioPreview({ base64, duration: recordTime });
                };
                reader.readAsDataURL(blob);
                stream.getTracks().forEach(t => t.stop());
            };

            recorder.start();
            setIsRecording(true);
            setRecordTime(0);
            recordTimerRef.current = setInterval(() => {
                setRecordTime(prev => prev + 1);
            }, 1000);
        } catch {
            alert('Microphone access denied');
        }
    };

    const stopRecording = () => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop();
        }
        if (recordTimerRef.current) clearInterval(recordTimerRef.current);
        setIsRecording(false);
    };

    const cancelRecording = () => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop();
        }
        if (recordTimerRef.current) clearInterval(recordTimerRef.current);
        setIsRecording(false);
        setRecordTime(0);
    };

    const formatSize = (bytes: number): string => {
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    };

    const formatDuration = (secs: number): string => {
        const m = Math.floor(secs / 60);
        const s = secs % 60;
        return `${m}:${s.toString().padStart(2, '0')}`;
    };

    return (
        <div className="relative border-t border-neutral-800/50 bg-neutral-900/30 backdrop-blur-sm">
            {/* Emoji Picker Popover */}
            <AnimatePresence>
                {showEmoji && (
                    <motion.div
                        ref={emojiPickerRef}
                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                        transition={{ duration: 0.2 }}
                        className="absolute bottom-full left-2 mb-2 z-50"
                    >
                        <EmojiPicker
                            onEmojiClick={handleEmojiSelect}
                            theme={Theme.DARK}
                            emojiStyle={EmojiStyle.NATIVE}
                            width={320}
                            height={360}
                            previewConfig={{ showPreview: false }}
                        />
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Media Previews */}
            {(imagePreview || videoPreview || audioPreview) && (
                <div className="px-4 pt-3 flex gap-3 flex-wrap">
                    {imagePreview && (
                        <div className="relative group">
                            <img src={`data:image/jpeg;base64,${imagePreview.base64}`} alt="preview" className="w-20 h-20 rounded-lg object-cover border border-neutral-700" />
                            <button onClick={() => setImagePreview(null)} className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-rose-500 text-white flex items-center justify-center hover:bg-rose-600 transition-colors">
                                <X className="w-3 h-3" />
                            </button>
                            <span className="text-[10px] text-neutral-500 block mt-1">{formatSize(imagePreview.size)}</span>
                        </div>
                    )}
                    {videoPreview && (
                        <div className="relative group">
                            <video src={`data:video/mp4;base64,${videoPreview.base64}`} className="w-20 h-20 rounded-lg object-cover border border-neutral-700" muted />
                            <button onClick={() => setVideoPreview(null)} className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-rose-500 text-white flex items-center justify-center hover:bg-rose-600 transition-colors">
                                <X className="w-3 h-3" />
                            </button>
                            <span className="text-[10px] text-neutral-500 block mt-1">{formatSize(videoPreview.size)}</span>
                        </div>
                    )}
                    {audioPreview && (
                        <div className="relative flex items-center gap-2 p-2 pr-7 rounded-lg bg-neutral-800/50 border border-neutral-700">
                            <Mic className="w-4 h-4 text-[#c5f04a]" />
                            <audio src={`data:audio/webm;base64,${audioPreview.base64}`} controls className="h-8 max-w-[160px]" />
                            <button onClick={() => setAudioPreview(null)} className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-rose-500 text-white flex items-center justify-center hover:bg-rose-600 transition-colors">
                                <X className="w-3 h-3" />
                            </button>
                        </div>
                    )}
                </div>
            )}

            {/* Recording Indicator */}
            <AnimatePresence>
                {isRecording && (
                    <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="px-4 pt-3"
                    >
                        <div className="flex items-center gap-3 p-3 rounded-lg bg-rose-500/10 border border-rose-500/20">
                            <span className="w-3 h-3 rounded-full bg-rose-500 animate-pulse" />
                            <span className="text-sm text-rose-400 font-medium">Recording... {formatDuration(recordTime)}</span>
                            <div className="flex-1 min-w-0 overflow-hidden">
                                <SiriWave color="#c5f04a" amplitude={0.6} frequency={4} speed={0.12} autostart={true} />
                            </div>
                            <button onClick={cancelRecording} className="flex-shrink-0 px-3 py-1 rounded-md text-xs font-semibold bg-neutral-800 text-neutral-400 hover:bg-neutral-700 transition-colors">Cancel</button>
                            <button onClick={stopRecording} className="flex-shrink-0 px-3 py-1 rounded-md text-xs font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/30 transition-colors">Stop</button>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Input Bar */}
            <div className="flex items-end gap-2 p-3">
                {/* Emoji Button */}
                <button
                    onClick={() => !disabled && setShowEmoji(!showEmoji)}
                    disabled={!!disabled}
                    className="group flex-shrink-0 w-9 h-9 rounded-lg flex items-center justify-center text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800/50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed relative"
                >
                    <Smile className="w-5 h-5" />
                    <span className="kb-tooltip kb-tooltip-top">Emoji</span>
                </button>

                {/* Image Upload */}
                <input ref={imageInputRef} type="file" accept="image/png,image/jpeg,image/gif,image/webp" onChange={handleImageSelect} className="hidden" />
                <button
                    onClick={() => imageInputRef.current?.click()}
                    disabled={!!disabled || isRecording}
                    className="group flex-shrink-0 w-9 h-9 rounded-lg flex items-center justify-center text-neutral-400 hover:text-blue-400 hover:bg-neutral-800/50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed relative"
                >
                    <ImageIcon className="w-5 h-5" />
                    <span className="kb-tooltip kb-tooltip-top">Send Image</span>
                </button>

                {/* Video Upload */}
                <input ref={videoInputRef} type="file" accept="video/mp4,video/quicktime" onChange={handleVideoSelect} className="hidden" />
                <button
                    onClick={() => videoInputRef.current?.click()}
                    disabled={!!disabled || isRecording}
                    className="group flex-shrink-0 w-9 h-9 rounded-lg flex items-center justify-center text-neutral-400 hover:text-purple-400 hover:bg-neutral-800/50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed relative"
                >
                    <Video className="w-5 h-5" />
                    <span className="kb-tooltip kb-tooltip-top">Send Video</span>
                </button>

                {/* Mic / Voice Recording */}
                <button
                    onClick={isRecording ? stopRecording : startRecording}
                    disabled={!!disabled || !!imagePreview || !!videoPreview}
                    className={`group flex-shrink-0 w-9 h-9 rounded-lg flex items-center justify-center transition-colors disabled:opacity-40 disabled:cursor-not-allowed relative ${
                        isRecording ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30' : 'text-neutral-400 hover:text-[#c5f04a] hover:bg-neutral-800/50'
                    }`}
                >
                    <Mic className="w-5 h-5" />
                    <span className="kb-tooltip kb-tooltip-top">Voice Recording</span>
                </button>

                {/* Text Input */}
                <textarea
                    ref={textareaRef}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder={placeholder || (disabled ? "Chat is disabled..." : "Type a message...")}
                    rows={1}
                    disabled={!!disabled}
                    className="flex-1 resize-none bg-neutral-800/50 border border-neutral-700/50 rounded-xl px-3 py-2 text-sm text-neutral-200 placeholder:text-neutral-500 focus:outline-none focus:ring-1 focus:ring-emerald-500/30 focus:border-emerald-500/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed scrollbar-custom"
                    style={{ maxHeight: '144px' }}
                />

                {/* Send Button */}
                <button
                    onClick={handleSend}
                    disabled={!canSend}
                    className="group flex-shrink-0 w-9 h-9 rounded-lg flex items-center justify-center bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/30 transition-colors disabled:opacity-30 disabled:cursor-not-allowed relative"
                >
                    {isSending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
                    <span className="kb-tooltip kb-tooltip-top">Send</span>
                </button>
            </div>
        </div>
    );
}
