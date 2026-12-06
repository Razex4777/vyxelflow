/**
 * Docs — Inline API Tester Widget
 * ==================================
 * Collapsible quick-test panel embedded in the docs.
 * Lets users test their API key with a single click.
 */

import { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Zap, AlertCircle, Loader2, Check, ChevronDown } from 'lucide-react';
import { cn } from '../../../utils/cn';
import { CopyButton, AVAILABLE_MODELS, GATEWAY_URL } from './doc-utils';

const ApiTester = () => {
  const [model, setModel] = useState(AVAILABLE_MODELS[0].id);
  const [apiKey, setApiKey] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [statusCode, setStatusCode] = useState<number | null>(null);
  const [responseTime, setResponseTime] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [isOpen, setIsOpen] = useState(false);

  const maskedKey = apiKey ? apiKey.slice(0, 6) + '••••' : 'YOUR_KEY';

  const runTest = useCallback(async () => {
    if (!apiKey.trim()) {
      setStatus('error');
      setErrorMsg('Enter your API key');
      return;
    }
    setStatus('loading');
    setStatusCode(null);
    setResponseTime(null);
    setErrorMsg('');
    const start = performance.now();
    try {
      const res = await fetch(`${GATEWAY_URL}/v1/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey.trim()}`,
        },
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: 'Say hello in one word.' }],
          max_tokens: 10,
        }),
      });
      const elapsed = Math.round(performance.now() - start);
      setStatusCode(res.status);
      setResponseTime(elapsed);
      if (res.ok) {
        setStatus('success');
      } else {
        const body = await res.text().catch(() => '');
        setStatus('error');
        setErrorMsg(`${res.status}: ${body.slice(0, 80)}`);
      }
    } catch (err: any) {
      setStatus('error');
      setResponseTime(Math.round(performance.now() - start));
      setErrorMsg(err.message || 'Network error');
    }
  }, [apiKey, model]);

  return (
    <div className="rounded-2xl border border-white/[0.06] bg-[#0D0F14] overflow-hidden">
      {/* Header toggle */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between px-3 py-3 text-left hover:bg-white/[0.02] transition-colors"
      >
        <div className="flex items-center gap-2">
          <div className={cn(
            "w-6 h-6 rounded-md flex items-center justify-center",
            status === 'success' ? 'bg-emerald-500/10' : status === 'error' ? 'bg-red-500/10' : 'bg-[#c5f04a]/10'
          )}>
            <Zap className={cn("w-3 h-3", status === 'success' ? 'text-emerald-400' : status === 'error' ? 'text-red-400' : 'text-[#c5f04a]')} />
          </div>
          <span className="text-[12px] font-bold text-white">Quick Test</span>
        </div>
        <ChevronDown className={cn("w-3.5 h-3.5 text-zinc-500 transition-transform duration-300", isOpen && "rotate-180")} />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="px-3 pb-3 space-y-2.5 border-t border-white/[0.04] pt-2.5">
              {/* Model */}
              <div>
                <label htmlFor="tester-model" className="text-[9px] font-bold uppercase tracking-widest text-zinc-500 mb-1 block">Model</label>
                <select
                  id="tester-model"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="w-full h-8 px-2.5 rounded-lg bg-[#181B24] border border-white/[0.06] text-[11px] text-white font-medium outline-none focus:border-[#c5f04a]/30 transition-colors appearance-none cursor-pointer"
                >
                  {AVAILABLE_MODELS.map(m => (
                    <option key={m.id} value={m.id}>{m.label}</option>
                  ))}
                </select>
              </div>

              {/* API Key */}
              <div>
                <label htmlFor="tester-apikey" className="text-[9px] font-bold uppercase tracking-widest text-zinc-500 mb-1 block">API Key</label>
                <input
                  id="tester-apikey"
                  name="vx_api_key_test_no_autofill"
                  type="password"
                  autoComplete="new-password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="vx_live_..."
                  className="w-full h-8 px-2.5 rounded-lg bg-[#181B24] border border-white/[0.06] text-[11px] text-white font-mono placeholder:text-zinc-600 outline-none focus:border-[#c5f04a]/30 transition-colors"
                />
                <p className="text-[9px] text-zinc-600 mt-0.5">Not stored. Client-side only.</p>
              </div>

              {/* Request Preview */}
              <div className="rounded-lg bg-[#0A0C12] border border-white/[0.04] overflow-hidden flex flex-col min-w-0 w-full">
                <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-white/[0.04] bg-white/[0.01]">
                  <span className="text-[8px] font-bold text-zinc-500 uppercase tracking-widest flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#c5f04a]" />
                    Request Preview
                  </span>
                  <CopyButton text={`curl ${GATEWAY_URL}/v1/chat/completions -H "Content-Type: application/json" -H "Authorization: Bearer YOUR_API_KEY" -d '{"model":"${model}","messages":[{"role":"user","content":"Say hello."}],"max_tokens":10}'`} />
                </div>
                <div className="px-2.5 py-2 text-[9px] leading-[1.6] font-mono break-words whitespace-pre-wrap w-full text-zinc-300">
                  <div className="text-emerald-400 font-bold mb-1">POST <span className="text-zinc-400 font-normal">/v1/chat/completions</span></div>
                  <div className="text-zinc-500 mb-2 truncate">Auth: <span className="text-white">{maskedKey}</span></div>
                  <div className="text-zinc-400 pl-1">
                    {'{'}<br/>
                    &nbsp;&nbsp;<span className="text-sky-300">"model"</span>: <span className="text-amber-300">"{model}"</span>,<br/>
                    &nbsp;&nbsp;<span className="text-sky-300">"messages"</span>: [{'{'}<br/>
                    &nbsp;&nbsp;&nbsp;&nbsp;<span className="text-sky-300">"role"</span>: <span className="text-amber-300">"user"</span>,<br/>
                    &nbsp;&nbsp;&nbsp;&nbsp;<span className="text-sky-300">"content"</span>: <span className="text-amber-300">"hello."</span><br/>
                    &nbsp;&nbsp;{'}'}],<br/>
                    &nbsp;&nbsp;<span className="text-sky-300">"max_tokens"</span>: <span className="text-purple-400">10</span><br/>
                    {'}'}
                  </div>
                </div>
              </div>

              {/* Run */}
              <button
                onClick={runTest}
                disabled={status === 'loading'}
                className={cn(
                  "w-full h-8 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all",
                  status === 'loading'
                    ? 'bg-zinc-800 text-zinc-400 cursor-wait'
                    : 'bg-[#c5f04a] hover:bg-[#d4f964] text-black'
                )}
              >
                {status === 'loading' ? (
                  <><Loader2 className="w-3 h-3 animate-spin" /> Testing...</>
                ) : (
                  <><Zap className="w-3 h-3" /> Send Request</>
                )}
              </button>

              {/* Result */}
              {status !== 'idle' && status !== 'loading' && (
                <motion.div
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={cn(
                    "rounded-lg p-2.5 border text-[10px] font-mono",
                    status === 'success'
                      ? 'bg-emerald-500/[0.06] border-emerald-500/20 text-emerald-400'
                      : 'bg-red-500/[0.06] border-red-500/20 text-red-400'
                  )}
                >
                  <div className="flex items-center gap-1.5">
                    {status === 'success' ? <Check className="w-3 h-3" /> : <AlertCircle className="w-3 h-3" />}
                    <span className="font-bold">{statusCode ? `${statusCode}` : 'Failed'}</span>
                    {responseTime !== null && <span className="text-zinc-500 ml-auto text-[9px]">{responseTime}ms</span>}
                  </div>
                  {status === 'error' && errorMsg && <p className="text-[9px] text-red-400/80 mt-1 break-all">{errorMsg}</p>}
                  {status === 'success' && <p className="text-[9px] text-emerald-400/80 mt-1">✓ Valid key. API reachable.</p>}
                </motion.div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default ApiTester;
