/**
 * Playground — Config Bar (Key + Model Selector)
 * ================================================
 * Top bar with API key dropdown, model dropdown, and clear chat button.
 */

import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Key, ChevronDown, Trash2, Plus,
} from 'lucide-react';
import { cn } from '../../../utils/cn';
import { fadeUp, MODELS, type ModelOption } from './types';

interface ApiKeyEntry {
  id: string;
  name: string;
  key_prefix: string;
}

interface ConfigBarProps {
  activeKeys: ApiKeyEntry[];
  keysLoading: boolean;
  selectedKeyId: string;
  setSelectedKeyId: (id: string) => void;
  selectedModel: string;
  setSelectedModel: (model: string) => void;
  messagesCount: number;
  clearChat: () => void;
}

const ConfigBar = ({
  activeKeys,
  keysLoading,
  selectedKeyId,
  setSelectedKeyId,
  selectedModel,
  setSelectedModel,
  messagesCount,
  clearChat,
}: ConfigBarProps) => {
  const [showKeyDropdown, setShowKeyDropdown] = useState(false);
  const [showModelDropdown, setShowModelDropdown] = useState(false);

  const keyDropdownRef = useRef<HTMLDivElement>(null);
  const modelDropdownRef = useRef<HTMLDivElement>(null);

  const selectedKey = activeKeys.find(k => k.id === selectedKeyId);
  const currentModel = MODELS.find(m => m.id === selectedModel) || MODELS[0];

  /* Close dropdowns on outside click */
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (keyDropdownRef.current && !keyDropdownRef.current.contains(e.target as Node)) setShowKeyDropdown(false);
      if (modelDropdownRef.current && !modelDropdownRef.current.contains(e.target as Node)) setShowModelDropdown(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  return (
    <motion.div variants={fadeUp} className="shrink-0 flex flex-col sm:flex-row gap-3 mb-4">
      {/* ─── API Key Selector ─── */}
      <div className="flex-1 relative" ref={keyDropdownRef}>
        <button
          onClick={() => setShowKeyDropdown(!showKeyDropdown)}
          className={cn(
            "w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-sm transition-all",
            selectedKey
              ? "bg-white/[0.04] border-emerald-500/20 hover:bg-white/[0.06]"
              : "bg-white/[0.04] border-white/[0.08] hover:bg-white/[0.06]"
          )}
        >
          <div className={cn(
            "w-7 h-7 rounded-lg flex items-center justify-center shrink-0",
            selectedKey ? "bg-emerald-500/10" : "bg-white/[0.06]"
          )}>
            <Key className={cn("w-3.5 h-3.5", selectedKey ? "text-emerald-400" : "text-zinc-500")} />
          </div>
          {selectedKey ? (
            <div className="flex-1 min-w-0 text-left">
              <span className="text-white font-medium block truncate text-xs">{selectedKey.name}</span>
              <span className="text-[10px] text-zinc-500 font-mono">{selectedKey.key_prefix}••••••••</span>
            </div>
          ) : (
            <span className="flex-1 text-left text-zinc-500">
              {keysLoading ? 'Loading keys...' : activeKeys.length === 0 ? 'No keys — create one first' : 'Select an API key'}
            </span>
          )}
          <ChevronDown className={cn("w-4 h-4 text-zinc-500 transition-transform shrink-0", showKeyDropdown && "rotate-180")} />
        </button>

        <AnimatePresence>
          {showKeyDropdown && (
            <motion.div
              initial={{ opacity: 0, y: -4, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.98 }}
              transition={{ duration: 0.15 }}
              className="absolute z-30 top-full mt-1.5 left-0 right-0 rounded-xl bg-[#16171f] border border-white/[0.08] shadow-2xl shadow-black/40 overflow-hidden backdrop-blur-xl"
            >
              {activeKeys.length > 0 ? (
                <div className="p-1.5 space-y-0.5">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-500 px-2 py-1.5">Your API Keys</p>
                  {activeKeys.map(key => (
                    <button
                      key={key.id}
                      onClick={() => {
                        setSelectedKeyId(key.id);
                        setShowKeyDropdown(false);
                      }}
                      className={cn(
                        "w-full flex items-center gap-2.5 px-2.5 py-2.5 rounded-lg text-left transition-all",
                        selectedKeyId === key.id
                          ? "bg-emerald-500/10 border border-emerald-500/15"
                          : "hover:bg-white/[0.04] border border-transparent"
                      )}
                    >
                      <div className={cn(
                        "w-7 h-7 rounded-lg flex items-center justify-center shrink-0",
                        selectedKeyId === key.id ? "bg-emerald-500/15" : "bg-white/[0.04]"
                      )}>
                        <Key className={cn("w-3.5 h-3.5", selectedKeyId === key.id ? "text-emerald-400" : "text-zinc-500")} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className="text-xs font-semibold block truncate text-white">{key.name}</span>
                        <span className="text-[10px] text-zinc-600 font-mono">{key.key_prefix}••••••••</span>
                      </div>
                      {selectedKeyId === key.id && (
                        <div className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                      )}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="p-4 text-center">
                  <Key className="w-6 h-6 text-zinc-600 mx-auto mb-2" />
                  <p className="text-xs text-zinc-500 mb-3">No API keys found</p>
                  <a
                    href="/gateway/keys"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#c5f04a]/10 text-[#c5f04a] text-xs font-semibold hover:bg-[#c5f04a]/20 transition-all"
                  >
                    <Plus className="w-3 h-3" />
                    Create Key
                  </a>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ─── Model Selector ─── */}
      <div className="relative w-full sm:w-64" ref={modelDropdownRef}>
        <button
          onClick={() => setShowModelDropdown(!showModelDropdown)}
          className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.08] text-sm transition-all hover:bg-white/[0.06]"
        >
          <currentModel.icon className={cn("w-4 h-4 shrink-0", currentModel.color)} />
          <span className="text-white font-medium truncate flex-1 text-left">{currentModel.label}</span>
          <ChevronDown className={cn("w-4 h-4 text-zinc-500 transition-transform shrink-0", showModelDropdown && "rotate-180")} />
        </button>

        <AnimatePresence>
          {showModelDropdown && (
            <motion.div
              initial={{ opacity: 0, y: -4, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.98 }}
              transition={{ duration: 0.15 }}
              className="absolute z-30 top-full mt-1.5 left-0 right-0 rounded-xl bg-[#16171f] border border-white/[0.08] shadow-2xl shadow-black/40 overflow-hidden backdrop-blur-xl"
            >
              <div className="p-1.5 space-y-0.5">
                {MODELS.map(model => (
                  <button
                    key={model.id}
                    onClick={() => { setSelectedModel(model.id); setShowModelDropdown(false); }}
                    className={cn(
                      "w-full flex items-center gap-2.5 px-2.5 py-2.5 rounded-lg text-left transition-all",
                      selectedModel === model.id
                        ? "bg-white/[0.06] text-white"
                        : "hover:bg-white/[0.04] text-zinc-400"
                    )}
                  >
                    <model.icon className={cn("w-4 h-4 shrink-0", model.color)} />
                    <div className="min-w-0 flex-1">
                      <span className="text-xs font-semibold block">{model.label}</span>
                      <span className="text-[10px] text-zinc-600">{model.provider} · {model.description}</span>
                    </div>
                    {selectedModel === model.id && (
                      <div className="w-2 h-2 rounded-full bg-[#c5f04a] shrink-0" />
                    )}
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ─── Clear Chat ─── */}
      {messagesCount > 0 && (
        <button
          onClick={clearChat}
          className="group relative shrink-0 p-2.5 rounded-xl bg-white/[0.04] border border-white/[0.06] text-zinc-400 hover:text-red-400 hover:bg-red-500/[0.06] transition-all"
        >
          <Trash2 className="w-4 h-4" />
          <span className="kb-tooltip kb-tooltip-bottom">Clear chat</span>
        </button>
      )}
    </motion.div>
  );
};

export default ConfigBar;
