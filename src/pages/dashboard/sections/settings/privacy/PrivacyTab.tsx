import { useState, useEffect, useCallback, useRef } from 'react';
import { Cookie, Database, Globe, Share2, Shield } from 'lucide-react';
import { Card, CardContent, Toggle } from '../../../../../global/components/ui';
import { useCookieConsent } from '../../../../../global/contexts/CookieConsentContext';
import { useUnsavedChanges } from '../../../../../global/contexts/UnsavedChangesContext';
import { useToast } from '../../../../../global/contexts/ToastContext';
import { cn } from '../../../../../utils/cn';

// ── Privacy preferences shape ──
interface PrivacyPrefs {
    publicProfile: boolean;
    dataSharing: boolean;   // maps to consent.marketing
    productImprovement: boolean; // maps to consent.analytics
}

const DEFAULTS: PrivacyPrefs = {
    publicProfile: true,
    dataSharing: false,
    productImprovement: false,
};

const mapConsentToPrefs = (consent: { publicProfile: boolean; marketing: boolean; analytics: boolean }): PrivacyPrefs => ({
    publicProfile: consent.publicProfile,
    dataSharing: consent.marketing,
    productImprovement: consent.analytics,
});

const PrivacyTab = () => {
    const { consent, updateConsent, openSettings } = useCookieConsent();
    const { setUnsavedChanges, clearAll } = useUnsavedChanges();
    const { success: toastSuccess, error: toastError } = useToast();

    const [prefs, setPrefs] = useState<PrivacyPrefs>(DEFAULTS);
    const [original, setOriginal] = useState<PrivacyPrefs>(DEFAULTS);
    const [isSaving, setIsSaving] = useState(false);
    const hasSyncedRef = useRef(false);

    // ── Sync local state from consent context (runs once) ──
    useEffect(() => {
        if (hasSyncedRef.current) return;
        const loaded = mapConsentToPrefs(consent);
        setPrefs(loaded);
        setOriginal(loaded);
        hasSyncedRef.current = true;
    }, [consent]);

    // ── Mutators ──
    const toggle = (key: keyof PrivacyPrefs) =>
        setPrefs(prev => ({ ...prev, [key]: !prev[key] }));

    // ── Dirty detection ──
    const hasChanges = useCallback(() => {
        return (Object.keys(DEFAULTS) as (keyof PrivacyPrefs)[]).some(k => prefs[k] !== original[k]);
    }, [prefs, original]);

    // ── Save ──
    const handleSave = useCallback(async () => {
        setIsSaving(true);
        try {
            // Persist consent changes
            await updateConsent({
                marketing: prefs.dataSharing,
                analytics: prefs.productImprovement,
                publicProfile: prefs.publicProfile,
            });

            setOriginal({ ...prefs });
            clearAll();
            toastSuccess('Privacy preferences saved');
        } catch (err) {
            console.error('[PrivacyTab] Save error:', err);
            toastError('Failed to save privacy preferences');
        } finally {
            setIsSaving(false);
        }
    }, [prefs, updateConsent, clearAll, toastSuccess, toastError]);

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

    return (
        <div className="space-y-6">
            <Card className="bg-[#141416] border border-white/[0.04] shadow-sm">
                <CardContent className="p-4 sm:p-6 md:p-8">
                    <h3 className="text-base sm:text-lg font-bold text-white mb-6">Data & Privacy</h3>

                    <div className="space-y-6">
                        <div className="flex items-center justify-between">
                            <div className="flex gap-4 flex-1">
                                <div className="p-2.5 rounded-xl bg-blue-500/10 text-blue-500 h-fit shrink-0">
                                    <Globe className="w-5 h-5" />
                                </div>
                                <div>
                                    <div className="text-sm font-bold text-white mb-1">Public Profile Visibility</div>
                                    <p className="text-xs text-neutral-400 max-w-sm">Allow your business profile to be searchable and visible to other users on the platform.</p>
                                </div>
                            </div>
                            <Toggle
                                checked={prefs.publicProfile}
                                onChange={() => toggle('publicProfile')}
                                size="md"
                            />
                        </div>

                        <div className="w-full h-px bg-white/[0.04]" />

                        <div className="flex items-center justify-between">
                            <div className="flex gap-4 flex-1">
                                <div className="p-2.5 rounded-xl bg-purple-500/10 text-purple-500 h-fit shrink-0">
                                    <Share2 className="w-5 h-5" />
                                </div>
                                <div>
                                    <div className="text-sm font-bold text-white mb-1">Data Sharing</div>
                                    <p className="text-xs text-neutral-400 max-w-sm">Allow usage data to be shared with third-party partners to improve service quality.</p>
                                </div>
                            </div>
                            <Toggle
                                checked={prefs.dataSharing}
                                onChange={() => toggle('dataSharing')}
                                size="md"
                            />
                        </div>

                        <div className="w-full h-px bg-white/[0.04]" />

                        <div className="flex items-center justify-between">
                            <div className="flex gap-4 flex-1">
                                <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-500 h-fit shrink-0">
                                    <Database className="w-5 h-5" />
                                </div>
                                <div>
                                    <div className="text-sm font-bold text-white mb-1">Product Improvement</div>
                                    <p className="text-xs text-neutral-400 max-w-sm">Allow us to store anonymized usage logs to train and improve AI models.</p>
                                </div>
                            </div>
                            <Toggle
                                checked={prefs.productImprovement}
                                onChange={() => toggle('productImprovement')}
                                size="md"
                            />
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Cookie Preferences */}
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-start gap-3">
                <Cookie className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                <div>
                    <h4 className="text-sm font-bold text-amber-500 mb-1">Cookie Preferences</h4>
                    <p className="text-xs text-amber-500/80 mb-3">
                        We use cookies to ensure you get the best experience on our website. Manage which categories you allow.
                    </p>
                    <button onClick={openSettings} className="text-xs font-bold underline text-amber-500 hover:text-amber-400">
                        Manage Cookie Settings
                    </button>
                </div>
            </div>

            {/* Current consent status */}
            <Card className="bg-[#141416] border border-white/[0.04] shadow-sm">
                <CardContent className="p-4 sm:p-6">
                    <div className="flex items-center gap-2 mb-4">
                        <Shield className="w-4 h-4 text-neutral-500" />
                        <h4 className="text-sm font-bold text-neutral-400">Consent Status</h4>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {([
                            { key: 'essential' as const, label: 'Essential', bg: 'bg-blue-500/10', border: 'border-blue-500/20', text: 'text-blue-400' },
                            { key: 'functional' as const, label: 'Functional', bg: 'bg-amber-500/10', border: 'border-amber-500/20', text: 'text-amber-400' },
                            { key: 'analytics' as const, label: 'Analytics', bg: 'bg-emerald-500/10', border: 'border-emerald-500/20', text: 'text-emerald-400' },
                            { key: 'marketing' as const, label: 'Marketing', bg: 'bg-purple-500/10', border: 'border-purple-500/20', text: 'text-purple-400' },
                        ]).map((cat) => {
                            const isActive = consent[cat.key];
                            return (
                                <div
                                    key={cat.key}
                                    className={cn(
                                        'px-3 py-2.5 rounded-xl border text-center',
                                        isActive ? `${cat.bg} ${cat.border}` : 'bg-neutral-900 border-white/[0.04]'
                                    )}
                                >
                                    <div className={cn(
                                        'text-xs font-bold',
                                        isActive ? cat.text : 'text-neutral-600'
                                    )}>
                                        {isActive ? 'Active' : 'Disabled'}
                                    </div>
                                    <div className="text-[10px] text-neutral-500 mt-0.5">{cat.label}</div>
                                </div>
                            );
                        })}
                    </div>
                </CardContent>
            </Card>
        </div>
    );
};

export default PrivacyTab;

