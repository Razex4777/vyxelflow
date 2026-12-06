/**
 * ActionDropdown — compact dropdown for picking a moderation action per
 * sub-rule (PII, attachment kind, etc).
 *
 * The dropdown supports an optional "Inherit" choice (value = null) which
 * tells the backend to fall back to the parent section's default action.
 *
 * Razex Xelite — built on top of the global Select so the styling stays
 * consistent across protocols.
 */

import { Eye, EyeOff, Trash2, Flag, Repeat } from 'lucide-react';
import { Select } from '@/global/components/ui';
import type { ModerationAction } from '@/supabase/types/protocols.types';

interface Props {
    /** Selected action. Pass `null` when the rule should inherit the parent default. */
    value: ModerationAction | null;
    onChange: (v: ModerationAction | null) => void;
    /** When true, adds an "Inherit default" option at the top. */
    allowInherit?: boolean;
    /** Default action shown next to the inherit label. */
    parentDefault?: ModerationAction;
    disabled?: boolean;
    className?: string;
}

const ICON: Record<ModerationAction, JSX.Element> = {
    hide: <EyeOff className="w-3.5 h-3.5" />,
    delete: <Trash2 className="w-3.5 h-3.5" />,
    flag_only: <Flag className="w-3.5 h-3.5" />,
};

const LABEL: Record<ModerationAction, string> = {
    hide: 'Hide',
    delete: 'Delete',
    flag_only: 'Flag only',
};

const HELP: Record<ModerationAction, string> = {
    hide: 'Reversible — visible only to author',
    delete: 'Permanent — irreversible',
    flag_only: 'Notify admin only',
};

export function ActionDropdown({
    value,
    onChange,
    allowInherit = false,
    parentDefault,
    disabled,
    className,
}: Props) {
    const options: Array<{ value: string; label: string; description?: string; icon?: JSX.Element }> = [];

    if (allowInherit) {
        options.push({
            value: '__inherit__',
            label: parentDefault ? `Inherit (${LABEL[parentDefault]})` : 'Inherit default',
            description: 'Use the section default',
            icon: <Repeat className="w-3.5 h-3.5" />,
        });
    }

    (['hide', 'delete', 'flag_only'] as const).forEach((a) => {
        options.push({
            value: a,
            label: LABEL[a],
            description: HELP[a],
            icon: ICON[a],
        });
    });

    const selected = value ?? '__inherit__';

    return (
        <Select
            options={options}
            value={selected}
            onChange={(v) => onChange(v === '__inherit__' ? null : (v as ModerationAction))}
            disabled={disabled}
            className={className}
        />
    );
}
