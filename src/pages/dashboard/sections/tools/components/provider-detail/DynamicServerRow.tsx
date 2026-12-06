import { useState, useEffect } from 'react';
import { Link, Trash2, Eye, EyeOff } from 'lucide-react';

// ─── DynamicServerRow Component ─────────────────────────────────────────────

export interface DynamicServerRowProps {
    paramKey: string;
    paramValue: string;
    prefix: string;
    suffix: string;
    existingKeys: string[];
    onUpdate: (oldKey: string, newKey: string, newValue: string) => void;
    onRemove: (key: string) => void;
    /** Secondary config support */
    secondaryKey?: string;
    secondaryValue?: string;
    secondarySuffix?: string;
    secondaryLabel?: string;
    onSecondaryUpdate?: (key: string, value: string) => void;
}

const DynamicServerRow = ({
    paramKey, paramValue, prefix, suffix, existingKeys,
    onUpdate, onRemove,
    secondaryKey, secondaryValue, secondarySuffix, secondaryLabel, onSecondaryUpdate,
}: DynamicServerRowProps) => {
    const initialLabel = paramKey
        .replace(prefix, '')
        .replace(suffix, '')
        .replace(/_/g, ' ')
        .split(' ')
        .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ');

    const [isEditingLabel, setIsEditingLabel] = useState(false);
    const [editLabel, setEditLabel] = useState(initialLabel);
    const [editValue, setEditValue] = useState(paramValue);
    const [editSecret, setEditSecret] = useState(secondaryValue || '');
    const [showSecret, setShowSecret] = useState(false);

    // Sync from parent if changed externally
    useEffect(() => {
        setEditValue(paramValue);
    }, [paramValue]);

    useEffect(() => {
        setEditSecret(secondaryValue || '');
    }, [secondaryValue]);

    const handleSaveTitle = () => {
        setIsEditingLabel(false);
        const trimmed = editLabel.trim().toUpperCase().replace(/\s+/g, '_').replace(/[^A-Z0-9_]/g, '');
        if (!trimmed) {
            setEditLabel(initialLabel);
            return;
        }
        const newKey = `${prefix}${trimmed}${suffix}`;
        if (newKey !== paramKey && existingKeys.includes(newKey)) {
            setEditLabel(initialLabel); // revert if duplicate
            return;
        }
        onUpdate(paramKey, newKey, editValue);
    };

    const handleValueChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setEditValue(e.target.value);
        onUpdate(paramKey, paramKey, e.target.value);
    };

    const handleSecretChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setEditSecret(e.target.value);
        if (secondaryKey && onSecondaryUpdate) {
            onSecondaryUpdate(secondaryKey, e.target.value);
        }
    };

    return (
        <div className="group rounded-2xl border border-white/[0.06] bg-white/[0.02] hover:border-white/10 transition-all overflow-hidden flex flex-col">
            {/* Server header */}
            <div className="flex items-center justify-between px-5 py-3 border-b border-white/[0.04]">
                <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-lg bg-rose-500/10 flex items-center justify-center">
                        <Link className="w-3.5 h-3.5 text-rose-400" />
                    </div>
                    {isEditingLabel ? (
                        <input
                            autoFocus
                            value={editLabel}
                            onChange={e => setEditLabel(e.target.value)}
                            onBlur={handleSaveTitle}
                            onKeyDown={e => e.key === 'Enter' && handleSaveTitle()}
                            className="bg-black/50 border border-white/10 rounded px-2 py-0.5 text-xs font-black uppercase text-white outline-none focus:border-rose-500/50"
                        />
                    ) : (
                        <span
                            onClick={() => setIsEditingLabel(true)}
                            className="text-xs font-black uppercase tracking-widest text-white cursor-pointer hover:text-rose-400 transition-colors border-b border-transparent hover:border-rose-400/30 border-dashed"
                            title="Click to edit name"
                        >
                            {editLabel} Server
                        </span>
                    )}

                    {paramValue && !isEditingLabel && (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-green-500/10 text-green-400 border border-green-500/20">
                            Connected
                        </span>
                    )}
                </div>
                <button
                    type="button"
                    onClick={() => onRemove(paramKey)}
                    className="p-1.5 rounded-lg text-neutral-600 hover:text-red-400 hover:bg-red-500/10 transition-all opacity-0 group-hover:opacity-100"
                    title="Remove server"
                >
                    <Trash2 className="w-3.5 h-3.5" />
                </button>
            </div>
            {/* Fields */}
            <div className="px-5 py-4 space-y-3">
                {/* Primary: Server URL */}
                <div>
                    <label className="text-[9px] font-bold uppercase tracking-wider text-neutral-600 mb-1 block">Server URL</label>
                    <input
                        type="text"
                        value={editValue}
                        onChange={handleValueChange}
                        placeholder={`Paste your ${initialLabel} Server URL here...`}
                        className="w-full bg-transparent text-sm font-mono text-white outline-none placeholder:text-neutral-700 truncate"
                        autoComplete="off"
                    />
                </div>
                {/* Secondary: Secret Token (if dual-config) */}
                {secondarySuffix && (
                    <div className="pt-2 border-t border-white/[0.04]">
                        <label className="text-[9px] font-bold uppercase tracking-wider text-neutral-600 mb-1 block">
                            {secondaryLabel || 'Secret Token'}
                        </label>
                        <div className="flex items-center gap-2">
                            <input
                                type={showSecret ? 'text' : 'password'}
                                value={editSecret}
                                onChange={handleSecretChange}
                                placeholder="Paste secret token..."
                                className="flex-1 bg-transparent text-sm font-mono text-white outline-none placeholder:text-neutral-700 truncate"
                                autoComplete="off"
                            />
                            <button
                                type="button"
                                onClick={() => setShowSecret(!showSecret)}
                                className="p-1 rounded text-neutral-600 hover:text-white transition-colors"
                                title={showSecret ? 'Hide' : 'Show'}
                            >
                                {showSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default DynamicServerRow;
