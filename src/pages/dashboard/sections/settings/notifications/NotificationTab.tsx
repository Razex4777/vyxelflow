import { useState, useEffect, useCallback, useRef } from 'react';
import {
    Mail, Volume2, Shield, Wrench, BarChart3, Monitor,
    Moon, Calendar, MessageSquare, Power, CreditCard, BrainCircuit,
} from 'lucide-react';
import { Card, CardContent } from '@/global/components/ui';
import { cn } from '@/utils/cn';
import { useNotifications } from '@/hooks/useNotifications';
import { useUnsavedChanges } from '@/global/contexts/UnsavedChangesContext';
import { useToast } from '@/global/contexts/ToastContext';

// ──────────────────────────────────────────────
// Types & Defaults (mirror Supabase column defaults)
// ──────────────────────────────────────────────
const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;
type WeekDay = typeof DAYS[number];

interface Prefs {
    enabled: boolean;
    sound_enabled: boolean;
    email_enabled: boolean;
    in_app_messages: boolean;
    in_app_protocols: boolean;
    in_app_tools: boolean;
    in_app_insights: boolean;
    in_app_system: boolean;
    in_app_billing: boolean;
    email_messages: boolean;
    email_protocols: boolean;
    email_tools: boolean;
    email_insights: boolean;
    email_system: boolean;
    email_billing: boolean;
    dnd_enabled: boolean;
    dnd_until: string | null;
    weekly_digest_enabled: boolean;
    weekly_digest_day: WeekDay;
}

type BoolKey = { [K in keyof Prefs]: Prefs[K] extends boolean ? K : never }[keyof Prefs];

const DEFAULTS: Prefs = {
    enabled: true,
    sound_enabled: true,
    email_enabled: true,
    in_app_messages: true,
    in_app_protocols: true,
    in_app_tools: true,
    in_app_insights: true,
    in_app_system: true,
    in_app_billing: true,
    email_messages: false,
    email_protocols: true,
    email_tools: true,
    email_insights: true,
    email_system: true,
    email_billing: true,
    dnd_enabled: false,
    dnd_until: null,
    weekly_digest_enabled: true,
    weekly_digest_day: 'monday',
};

/** Extract only the Prefs-shaped keys from a full NotificationPreferences row, with safe defaults */
const toPrefs = (data: Record<string, unknown>): Prefs => ({
    enabled: (data.enabled as boolean) ?? DEFAULTS.enabled,
    sound_enabled: (data.sound_enabled as boolean) ?? DEFAULTS.sound_enabled,
    email_enabled: (data.email_enabled as boolean) ?? DEFAULTS.email_enabled,
    in_app_messages: (data.in_app_messages as boolean) ?? DEFAULTS.in_app_messages,
    in_app_protocols: (data.in_app_protocols as boolean) ?? DEFAULTS.in_app_protocols,
    in_app_tools: (data.in_app_tools as boolean) ?? DEFAULTS.in_app_tools,
    in_app_insights: (data.in_app_insights as boolean) ?? DEFAULTS.in_app_insights,
    in_app_system: (data.in_app_system as boolean) ?? DEFAULTS.in_app_system,
    in_app_billing: (data.in_app_billing as boolean) ?? DEFAULTS.in_app_billing,
    email_messages: (data.email_messages as boolean) ?? DEFAULTS.email_messages,
    email_protocols: (data.email_protocols as boolean) ?? DEFAULTS.email_protocols,
    email_tools: (data.email_tools as boolean) ?? DEFAULTS.email_tools,
    email_insights: (data.email_insights as boolean) ?? DEFAULTS.email_insights,
    email_system: (data.email_system as boolean) ?? DEFAULTS.email_system,
    email_billing: (data.email_billing as boolean) ?? DEFAULTS.email_billing,
    dnd_enabled: (data.dnd_enabled as boolean) ?? DEFAULTS.dnd_enabled,
    dnd_until: (data.dnd_until as string) ?? DEFAULTS.dnd_until,
    weekly_digest_enabled: (data.weekly_digest_enabled as boolean) ?? DEFAULTS.weekly_digest_enabled,
    weekly_digest_day: (data.weekly_digest_day as WeekDay) ?? DEFAULTS.weekly_digest_day,
});

// ──────────────────────────────────────────────
// Reusable Toggle Row
// ──────────────────────────────────────────────
interface ToggleRowProps {
    id: string;
    icon: React.ElementType;
    iconColor: string;
    label: string;
    description: string;
    checked: boolean;
    onChange: () => void;
    disabled?: boolean;
}

const ToggleRow = ({ id, icon: Icon, iconColor, label, description, checked, onChange, disabled }: ToggleRowProps) => (
    <div className={cn('flex items-center justify-between', disabled && 'opacity-40 pointer-events-none')}>
        <div className="flex gap-4 flex-1">
            <div className={cn('p-2.5 rounded-xl h-fit shrink-0', iconColor)}>
                <Icon className="w-5 h-5" />
            </div>
            <div>
                <div id={`${id}-label`} className="text-sm font-bold text-white mb-1">{label}</div>
                <p className="text-xs text-neutral-400 max-w-sm">{description}</p>
            </div>
        </div>
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            aria-labelledby={`${id}-label`}
            onClick={onChange}
            className={cn(
                'w-11 h-6 rounded-full transition-colors relative shrink-0',
                checked ? 'bg-[#c5f04a]' : 'bg-neutral-700',
            )}
        >
            <div className={cn(
                'absolute top-1 left-1 w-4 h-4 rounded-full transition-transform',
                checked ? 'translate-x-5 bg-[#0a0b0d]' : 'translate-x-0 bg-white',
            )} />
        </button>
    </div>
);

const Divider = () => <div className="w-full h-px bg-white/[0.04]" />;

/** Format an ISO string for datetime-local input (YYYY-MM-DDTHH:mm) */
const toDatetimeLocal = (iso: string | null): string => {
    if (!iso) return '';
    try {
        return new Date(iso).toISOString().slice(0, 16);
    } catch {
        return '';
    }
};

// ──────────────────────────────────────────────
// NotificationTab
// ──────────────────────────────────────────────
const NotificationTab = () => {
    const { preferences: contextPrefs, isLoading, updatePreferences } = useNotifications();
    const { setUnsavedChanges, clearAll } = useUnsavedChanges();
    const { success: toastSuccess, error: toastError } = useToast();

    const [prefs, setPrefs] = useState<Prefs>(DEFAULTS);
    const [original, setOriginal] = useState<Prefs>(DEFAULTS);
    const [isSaving, setIsSaving] = useState(false);
    const hasSyncedRef = useRef(false);

    // ── Sync local state from context preferences (runs once when context loads) ──
    useEffect(() => {
        if (hasSyncedRef.current || !contextPrefs) return;
        const loaded = toPrefs(contextPrefs as unknown as Record<string, unknown>);
        setPrefs(loaded);
        setOriginal(loaded);
        hasSyncedRef.current = true;
    }, [contextPrefs]);

    // ── Mutators ──
    const toggle = (key: BoolKey) => setPrefs(prev => ({ ...prev, [key]: !prev[key] }));
    const setDay = (day: WeekDay) => setPrefs(prev => ({ ...prev, weekly_digest_day: day }));
    const setDndUntil = (value: string) => {
        setPrefs(prev => ({
            ...prev,
            dnd_until: value ? new Date(value).toISOString() : null,
        }));
    };

    // ── Dirty detection ──
    const hasChanges = useCallback(() => {
        return (Object.keys(DEFAULTS) as (keyof Prefs)[]).some(k => prefs[k] !== original[k]);
    }, [prefs, original]);

    // ── Save via context (keeps NotificationContext.preferences in sync) ──
    const handleSave = useCallback(async () => {
        setIsSaving(true);
        try {
            await updatePreferences({ ...prefs });
            setOriginal({ ...prefs });
            clearAll();
            toastSuccess('Notification preferences saved');
        } catch (err) {
            console.error('[NotificationTab] Save error:', err);
            toastError('Failed to save preferences');
        } finally {
            setIsSaving(false);
        }
    }, [prefs, updatePreferences, clearAll]);

    // ── Reset ──
    const handleReset = useCallback(() => {
        setPrefs({ ...original });
    }, [original]);

    // ── Wire UnsavedChangesProvider ──
    useEffect(() => {
        const dirty = hasChanges();
        setUnsavedChanges({
            isDirty: dirty,
            isSaving,
            onSave: dirty ? handleSave : null,
            onReset: dirty ? handleReset : null,
        });
    }, [hasChanges, isSaving, handleSave, handleReset, setUnsavedChanges]);

    // ── Loading state ──
    if (isLoading) {
        return (
            <div className="space-y-6">
                <div className="h-48 bg-[#141416] rounded-xl border border-white/[0.04] p-6 shadow-sm animate-pulse">
                    <div className="w-40 h-6 bg-white/5 rounded-md mb-6" />
                    <div className="flex justify-between items-center mb-6">
                        <div className="flex gap-4 items-center">
                            <div className="w-10 h-10 rounded-xl bg-white/5 shrink-0" />
                            <div className="flex flex-col gap-2">
                                <div className="w-48 h-4 bg-white/5 rounded-md" />
                                <div className="w-72 h-3 bg-white/5 rounded-md" />
                            </div>
                        </div>
                        <div className="w-11 h-6 rounded-full bg-white/5" />
                    </div>
                    <div className="w-full h-px bg-white/[0.04] mb-6" />
                    <div className="flex justify-between items-center">
                        <div className="flex gap-4 items-center">
                            <div className="w-10 h-10 rounded-xl bg-white/5 shrink-0" />
                            <div className="flex flex-col gap-2">
                                <div className="w-32 h-4 bg-white/5 rounded-md" />
                                <div className="w-64 h-3 bg-white/5 rounded-md" />
                            </div>
                        </div>
                        <div className="w-11 h-6 rounded-full bg-white/5" />
                    </div>
                </div>
                <div className="h-64 bg-[#141416] rounded-xl border border-white/[0.04] p-6 shadow-sm animate-pulse">
                    <div className="w-40 h-6 bg-white/5 rounded-md mb-6" />
                    {[1, 2, 3].map((i) => (
                        <div key={i}>
                            <div className="flex justify-between items-center mb-6">
                                <div className="flex gap-4 items-center">
                                    <div className="w-10 h-10 rounded-xl bg-white/5 shrink-0" />
                                    <div className="flex flex-col gap-2">
                                        <div className="w-32 h-4 bg-white/5 rounded-md" />
                                        <div className="w-56 h-3 bg-white/5 rounded-md" />
                                    </div>
                                </div>
                                <div className="w-11 h-6 rounded-full bg-white/5" />
                            </div>
                            {i !== 3 && <div className="w-full h-px bg-white/[0.04] mb-6" />}
                        </div>
                    ))}
                </div>
            </div>
        );
    }

    const masterOff = !prefs.enabled;

    return (
        <div className="space-y-6">
            {/* ── Master Controls ── */}
            <Card className="bg-[#141416] border border-white/[0.04] shadow-sm">
                <CardContent className="p-4 sm:p-6 md:p-8">
                    <h3 className="text-base sm:text-lg font-bold text-white mb-6">Master Controls</h3>
                    <div className="space-y-6">
                        <ToggleRow
                            id="enabled"
                            icon={Power}
                            iconColor="bg-[#c5f04a]/10 text-[#c5f04a]"
                            label="Enable Notifications"
                            description="Master switch for all in-app and email notifications."
                            checked={prefs.enabled}
                            onChange={() => toggle('enabled')}
                        />
                        <Divider />
                        <ToggleRow
                            id="sound"
                            icon={Volume2}
                            iconColor="bg-[#c5f04a]/10 text-[#c5f04a]"
                            label="Notification Sound"
                            description="Play a sound when new notifications arrive."
                            checked={prefs.sound_enabled}
                            onChange={() => toggle('sound_enabled')}
                            disabled={masterOff}
                        />
                    </div>
                </CardContent>
            </Card>

            {/* ── In-App Notifications ── */}
            <Card className="bg-[#141416] border border-white/[0.04] shadow-sm">
                <CardContent className="p-4 sm:p-6 md:p-8">
                    <h3 className="text-base sm:text-lg font-bold text-white mb-1">In-App Notifications</h3>
                    <p className="text-xs text-neutral-500 mb-6">Choose which categories appear in your notification panel.</p>
                    <div className="space-y-6">
                        <ToggleRow
                            id="in_app_messages"
                            icon={MessageSquare}
                            iconColor="bg-[#c5f04a]/10 text-[#c5f04a]"
                            label="Messages"
                            description="New messages, conversations, and first-time users."
                            checked={prefs.in_app_messages}
                            onChange={() => toggle('in_app_messages')}
                            disabled={masterOff}
                        />
                        <Divider />
                        <ToggleRow
                            id="in_app_protocols"
                            icon={Shield}
                            iconColor="bg-[#c5f04a]/10 text-[#c5f04a]"
                            label="Protocols & Owner Inbox"
                            description="Urgence escalations, Ask-the-Owner questions, SLA expiry, follow-up alerts, and security events."
                            checked={prefs.in_app_protocols}
                            onChange={() => toggle('in_app_protocols')}
                            disabled={masterOff}
                        />
                        <Divider />
                        <ToggleRow
                            id="in_app_tools"
                            icon={Wrench}
                            iconColor="bg-[#c5f04a]/10 text-[#c5f04a]"
                            label="Tools"
                            description="Tool approval requests and MCP activity."
                            checked={prefs.in_app_tools}
                            onChange={() => toggle('in_app_tools')}
                            disabled={masterOff}
                        />
                        <Divider />
                        <ToggleRow
                            id="in_app_insights"
                            icon={BarChart3}
                            iconColor="bg-[#c5f04a]/10 text-[#c5f04a]"
                            label="Insights"
                            description="Sentiment changes, performance reports, and analytics."
                            checked={prefs.in_app_insights}
                            onChange={() => toggle('in_app_insights')}
                            disabled={masterOff}
                        />
                        <Divider />
                        <ToggleRow
                            id="in_app_system"
                            icon={Monitor}
                            iconColor="bg-[#c5f04a]/10 text-[#c5f04a]"
                            label="System"
                            description="Platform updates, maintenance, and health alerts."
                            checked={prefs.in_app_system}
                            onChange={() => toggle('in_app_system')}
                            disabled={masterOff}
                        />
                        <Divider />
                        <ToggleRow
                            id="in_app_billing"
                            icon={CreditCard}
                            iconColor="bg-[#c5f04a]/10 text-[#c5f04a]"
                            label="Billing"
                            description="Subscription updates, payment statuses, token usage warnings (80%/100%), and renewals."
                            checked={prefs.in_app_billing}
                            onChange={() => toggle('in_app_billing')}
                            disabled={masterOff}
                        />
                    </div>
                </CardContent>
            </Card>

            {/* ── Email Notifications ── */}
            <Card className="bg-[#141416] border border-white/[0.04] shadow-sm">
                <CardContent className="p-4 sm:p-6 md:p-8">
                    <h3 className="text-base sm:text-lg font-bold text-white mb-1">Email Notifications</h3>
                    <p className="text-xs text-neutral-500 mb-6">Control which notifications are sent to your email.</p>
                    <div className="space-y-6">
                        <ToggleRow
                            id="email_enabled"
                            icon={Mail}
                            iconColor="bg-[#c5f04a]/10 text-[#c5f04a]"
                            label="Enable Email Notifications"
                            description="Master switch for all email notifications."
                            checked={prefs.email_enabled}
                            onChange={() => toggle('email_enabled')}
                            disabled={masterOff}
                        />
                        <Divider />
                        <ToggleRow
                            id="email_messages"
                            icon={MessageSquare}
                            iconColor="bg-[#c5f04a]/10 text-[#c5f04a]"
                            label="Messages"
                            description="Email alerts for new messages and conversations."
                            checked={prefs.email_messages}
                            onChange={() => toggle('email_messages')}
                            disabled={masterOff || !prefs.email_enabled}
                        />
                        <Divider />
                        <ToggleRow
                            id="email_protocols"
                            icon={Shield}
                            iconColor="bg-[#c5f04a]/10 text-[#c5f04a]"
                            label="Protocols & Owner Inbox"
                            description="Email alerts for Ask-the-Owner questions, follow-ups, SLA expiry, answers delivered, and security events."
                            checked={prefs.email_protocols}
                            onChange={() => toggle('email_protocols')}
                            disabled={masterOff || !prefs.email_enabled}
                        />
                        <Divider />
                        <ToggleRow
                            id="email_tools"
                            icon={Wrench}
                            iconColor="bg-[#c5f04a]/10 text-[#c5f04a]"
                            label="Tools"
                            description="Email alerts for tool approvals and MCP events."
                            checked={prefs.email_tools}
                            onChange={() => toggle('email_tools')}
                            disabled={masterOff || !prefs.email_enabled}
                        />
                        <Divider />
                        <ToggleRow
                            id="email_insights"
                            icon={BarChart3}
                            iconColor="bg-[#c5f04a]/10 text-[#c5f04a]"
                            label="Insights"
                            description="Email reports on sentiment and performance changes."
                            checked={prefs.email_insights}
                            onChange={() => toggle('email_insights')}
                            disabled={masterOff || !prefs.email_enabled}
                        />
                        <Divider />
                        <ToggleRow
                            id="email_system"
                            icon={Monitor}
                            iconColor="bg-[#c5f04a]/10 text-[#c5f04a]"
                            label="System"
                            description="Critical platform updates and maintenance alerts."
                            checked={prefs.email_system}
                            onChange={() => toggle('email_system')}
                            disabled={masterOff || !prefs.email_enabled}
                        />
                        <Divider />
                        <ToggleRow
                            id="email_billing"
                            icon={CreditCard}
                            iconColor="bg-[#c5f04a]/10 text-[#c5f04a]"
                            label="Billing"
                            description="Invoices, expiring subscriptions, token usage alerts, and payment receipts."
                            checked={prefs.email_billing}
                            onChange={() => toggle('email_billing')}
                            disabled={masterOff || !prefs.email_enabled}
                        />
                    </div>
                </CardContent>
            </Card>

            {/* ── Schedule ── */}
            <Card className="bg-[#141416] border border-white/[0.04] shadow-sm">
                <CardContent className="p-4 sm:p-6 md:p-8">
                    <h3 className="text-base sm:text-lg font-bold text-white mb-6">Schedule</h3>
                    <div className="space-y-6">
                        <ToggleRow
                            id="weekly_digest"
                            icon={Calendar}
                            iconColor="bg-[#c5f04a]/10 text-[#c5f04a]"
                            label="Weekly Digest"
                            description="Receive a weekly performance summary and AI insights via email."
                            checked={prefs.weekly_digest_enabled}
                            onChange={() => toggle('weekly_digest_enabled')}
                            disabled={masterOff}
                        />

                        {/* Day selector pills */}
                        {prefs.weekly_digest_enabled && !masterOff && (
                            <div className="ml-14 flex flex-wrap gap-2">
                                {DAYS.map(day => (
                                    <button
                                        key={day}
                                        onClick={() => setDay(day)}
                                        className={cn(
                                            'px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-all',
                                            prefs.weekly_digest_day === day
                                                ? 'bg-[#c5f04a] text-[#0a0b0d] shadow-lg shadow-[#c5f04a]/20'
                                                : 'bg-[#1c1c1f] border border-white/[0.04] text-neutral-400 hover:text-white hover:bg-white/[0.04]',
                                        )}
                                    >
                                        {day.slice(0, 3)}
                                    </button>
                                ))}
                            </div>
                        )}

                        <Divider />

                        <ToggleRow
                            id="dnd"
                            icon={Moon}
                            iconColor="bg-[#c5f04a]/10 text-[#c5f04a]"
                            label="Do Not Disturb"
                            description="Temporarily mute all notifications and sounds."
                            checked={prefs.dnd_enabled}
                            onChange={() => toggle('dnd_enabled')}
                        />

                        {/* DND datetime picker + info */}
                        {prefs.dnd_enabled && (
                            <div className="ml-14 space-y-3">
                                <div>
                                    <label
                                        htmlFor="dnd_until"
                                        className="text-xs font-bold text-neutral-400 uppercase tracking-wider mb-1.5 block"
                                    >
                                        Pause Until (optional)
                                    </label>
                                    <input
                                        id="dnd_until"
                                        type="datetime-local"
                                        value={toDatetimeLocal(prefs.dnd_until)}
                                        onChange={(e) => setDndUntil(e.target.value)}
                                        min={new Date().toISOString().slice(0, 16)}
                                        className="w-full max-w-xs bg-[#1c1c1f] border border-white/[0.04] rounded-xl py-2.5 px-4 text-sm text-white focus:ring-2 focus:ring-[#c5f04a]/50 focus:border-[#c5f04a] outline-none transition-all [color-scheme:dark]"
                                    />
                                </div>
                                <div className="p-3 rounded-xl bg-[#c5f04a]/5 border border-[#c5f04a]/10">
                                    <p className="text-xs text-[#c5f04a]">
                                        {prefs.dnd_until
                                            ? `Notifications silenced until ${new Date(prefs.dnd_until).toLocaleString()}.`
                                            : 'All notifications silenced indefinitely until you turn this off.'}
                                    </p>
                                </div>
                            </div>
                        )}
                    </div>
                </CardContent>
            </Card>
        </div>
    );
};

export default NotificationTab;
