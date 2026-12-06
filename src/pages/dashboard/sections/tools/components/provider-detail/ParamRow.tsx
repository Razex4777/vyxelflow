import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

// ─── ParamRow Component ─────────────────────────────────────────────────────

export interface ParamRowProps {
    label: string;
    value: string;
    onChange: (val: string) => void;
}

const ParamRow = ({ label, value, onChange }: ParamRowProps) => {
    const [visible, setVisible] = useState(false);

    return (
        <div className="flex flex-col lg:flex-row lg:items-center gap-3 lg:gap-4 p-4 rounded-xl border bg-white/[0.02] border-white/5 hover:border-white/10 transition-all">
            <div className="flex-shrink-0 w-full lg:w-48 xl:w-64">
                <span className="text-xs font-mono font-bold tracking-wide text-neutral-400 break-all">
                    {label}
                </span>
            </div>

            <div className="flex-1 relative w-full">
                <input
                    type={visible ? "text" : "password"}
                    value={value}
                    onChange={e => onChange(e.target.value)}
                    placeholder={`Enter ${label}…`}
                    autoComplete="one-time-code"
                    data-form-type="other"
                    data-lpignore="true"
                    data-1p-ignore
                    className="w-full bg-transparent text-sm font-mono text-white outline-none pr-8 placeholder:text-neutral-600 truncate"
                />
                <button
                    type="button"
                    onClick={() => setVisible(v => !v)}
                    className="absolute right-0 top-1/2 -translate-y-1/2 p-1 rounded text-neutral-500 hover:text-white transition-colors"
                >
                    {visible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
            </div>
        </div>
    );
};

export default ParamRow;
