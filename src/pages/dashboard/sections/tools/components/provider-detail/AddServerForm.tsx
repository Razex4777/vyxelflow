import { useState } from 'react';
import { Plus } from 'lucide-react';

// ─── AddServerForm Component ────────────────────────────────────────────────

export interface AddServerFormProps {
    prefix: string;
    suffix: string;
    existingKeys: string[];
    onAdd: (key: string, value: string, secondaryKey?: string, secondaryValue?: string) => void;
    onCancel: () => void;
    /** Optional secondary suffix for dual-config (e.g. '_SECRET_TOKEN') */
    secondarySuffix?: string;
    secondaryPlaceholder?: string;
    secondaryLabel?: string;
}

const AddServerForm = ({ prefix, suffix, existingKeys, onAdd, onCancel, secondarySuffix, secondaryPlaceholder, secondaryLabel }: AddServerFormProps) => {
    const [name, setName] = useState('');
    const [url, setUrl] = useState('');
    const [secret, setSecret] = useState('');
    const [error, setError] = useState('');

    const handleAdd = () => {
        const trimmed = name.trim().toUpperCase().replace(/\s+/g, '_').replace(/[^A-Z0-9_]/g, '');
        if (!trimmed) {
            setError('Enter a server name');
            return;
        }
        const key = `${prefix}${trimmed}${suffix}`;
        if (existingKeys.includes(key)) {
            setError('This server already exists');
            return;
        }
        setError('');

        // Build secondary key if dual-config is enabled
        const secKey = secondarySuffix ? `${prefix}${trimmed}${secondarySuffix}` : undefined;
        onAdd(key, url, secKey, secret || undefined);

        setName('');
        setUrl('');
        setSecret('');
    };

    return (
        <div className="group rounded-2xl border border-rose-500/30 bg-rose-500/[0.02] p-5 space-y-4">
            <h4 className="text-xs font-black uppercase tracking-widest text-rose-400 flex items-center gap-2">
                <Plus className="w-4 h-4" /> Add New Server
            </h4>

            <div className="space-y-4">
                <div className="space-y-2">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Server Title</label>
                    <input
                        type="text"
                        value={name}
                        autoFocus
                        onChange={e => { setName(e.target.value); setError(''); }}
                        placeholder="e.g. Calendar, Gmail, CRM"
                        className="w-full px-4 py-3 rounded-xl bg-white/[0.02] border border-white/[0.06] text-sm font-medium text-white placeholder:text-neutral-600 outline-none focus:border-rose-500/40 focus:bg-rose-500/[0.02] transition-all"
                    />
                </div>
                <div className="space-y-2">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Server URL (SSE)</label>
                    <input
                        type="text"
                        value={url}
                        onChange={e => setUrl(e.target.value)}
                        placeholder="https://mcp.getknit.dev/..."
                        className="w-full px-4 py-3 rounded-xl bg-white/[0.02] border border-white/[0.06] text-sm font-mono text-white placeholder:text-neutral-600 outline-none focus:border-rose-500/40 focus:bg-rose-500/[0.02] transition-all"
                    />
                </div>
                {/* Secondary field (e.g. Server Secret Token) */}
                {secondarySuffix && (
                    <div className="space-y-2">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                            {secondaryLabel || 'Secret Token'}
                            <span className="text-neutral-700 ml-1">(optional)</span>
                        </label>
                        <input
                            type="password"
                            value={secret}
                            onChange={e => setSecret(e.target.value)}
                            onKeyDown={e => e.key === 'Enter' && handleAdd()}
                            placeholder={secondaryPlaceholder || 'Paste your secret token...'}
                            className="w-full px-4 py-3 rounded-xl bg-white/[0.02] border border-white/[0.06] text-sm font-mono text-white placeholder:text-neutral-600 outline-none focus:border-rose-500/40 focus:bg-rose-500/[0.02] transition-all"
                        />
                    </div>
                )}
            </div>

            {error && (
                <p className="text-[10px] font-bold text-red-400">{error}</p>
            )}

            <div className="flex items-center gap-2 pt-2">
                <button
                    onClick={handleAdd}
                    disabled={!name.trim() || !url.trim()}
                    className="flex-1 px-4 py-3 rounded-xl bg-rose-500/10 text-rose-400 border border-rose-500/20 text-xs font-black uppercase tracking-widest hover:bg-rose-500/20 hover:border-rose-500/40 transition-all disabled:opacity-30 disabled:cursor-not-allowed"
                >
                    Save Server
                </button>
                <button
                    onClick={onCancel}
                    className="px-4 py-3 rounded-xl bg-white/[0.02] text-neutral-400 border border-white/[0.06] text-xs font-black uppercase tracking-widest hover:bg-white/[0.05] transition-all"
                >
                    Cancel
                </button>
            </div>
        </div>
    );
};

export default AddServerForm;
