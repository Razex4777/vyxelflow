import { useState, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { Lock, Smartphone, Shield, KeyRound, CheckCircle2, AlertCircle, Loader2, ShieldCheck, ShieldOff, Copy, CheckCheck, Download, Mail, RefreshCw, Key } from 'lucide-react';
import CrystalLoader from '../../../../../global/components/ui/CrystalLoader';
import { supabase } from '../../../../../supabase';
import { Card, CardContent } from '../../../../../global/components/ui';
import { useToast } from '../../../../../global/contexts/ToastContext';
import { backupCodeService } from '../../../../../supabase/two_factor_auth';

type AuthProvider = 'email' | 'google' | 'unknown';

// ─── MFA / 2FA types ──────────────────────────────────────────────────────
type MfaView = 'status' | 'enroll' | 'enrolling' | 'unenroll_verify' | 'backup_codes';

interface TotpFactor {
    id: string;
    friendly_name: string | undefined;
    status: string;
}

const SecurityTab = () => {
    const toast = useToast();
    const location = useLocation();
    const [authProvider, setAuthProvider] = useState<AuthProvider>('unknown');
    const [loadingProvider, setLoadingProvider] = useState(true);

    // ── 2FA state ────────────────────────────────────────────────────────────
    const [mfaFactors, setMfaFactors] = useState<TotpFactor[]>([]);
    const [mfaLoading, setMfaLoading] = useState(true);
    const [mfaView, setMfaView] = useState<MfaView>('status');
    const [enrollFactorId, setEnrollFactorId] = useState('');
    const [enrollQr, setEnrollQr] = useState('');
    const [enrollSecret, setEnrollSecret] = useState('');
    const [enrollCode, setEnrollCode] = useState('');
    const [enrollError, setEnrollError] = useState('');
    const [enrollBusy, setEnrollBusy] = useState(false);
    const [secretCopied, setSecretCopied] = useState(false);

    // ── Unenroll verification state ─────────────────────────────────────────
    const [unenrollMethod, setUnenrollMethod] = useState<'password' | 'totp'>('password');
    const [unenrollPassword, setUnenrollPassword] = useState('');
    const [unenrollTotpCode, setUnenrollTotpCode] = useState('');
    const [unenrollError, setUnenrollError] = useState('');

    // ── Backup codes state ──────────────────────────────────────────────────
    const [backupCodes, setBackupCodes] = useState<string[]>([]);
    const [backupCodesRemaining, setBackupCodesRemaining] = useState(0);
    const [codesCopied, setCodesCopied] = useState(false);
    const [sendingEmail, setSendingEmail] = useState(false);
    const [regenerating, setRegenerating] = useState(false);

    // Password form state
    const [passwordData, setPasswordData] = useState({
        currentPassword: '',
        newPassword: '',
        confirmPassword: ''
    });
    const [changingPassword, setChangingPassword] = useState(false);

    // ── Load MFA factors & backup code count ──────────────────────────────
    const loadMfaFactors = useCallback(async () => {
        setMfaLoading(true);
        try {
            const { data, error } = await supabase.auth.mfa.listFactors();
            if (error) throw error;
            const verified = (data?.totp ?? []).filter((f) => f.status === 'verified');
            setMfaFactors(verified.map((f) => ({
                id: f.id,
                friendly_name: f.friendly_name ?? undefined,
                status: f.status,
            })));

            // Load backup code count
            const { data: { user } } = await supabase.auth.getUser();
            if (user) {
                const count = await backupCodeService.getRemainingCount(user.id);
                setBackupCodesRemaining(count);
            }
        } catch {
            /* silent – show status card as disabled */
        } finally {
            setMfaLoading(false);
        }
    }, []);

    useEffect(() => { loadMfaFactors(); }, [loadMfaFactors]);

    // Show notification if user arrived after backup code recovery (2FA was reset)
    useEffect(() => {
        if ((location.state as any)?.mfaReset) {
            toast.info('2FA was reset after backup code recovery. Re-enable it below when ready.');
            // Clear the state so it doesn't re-show on navigation
            window.history.replaceState({}, '');
        }
    }, [location.state, toast]);

    // Start TOTP enrollment
    const handleStartEnroll = async () => {
        setEnrollError('');
        setEnrollCode('');
        setMfaView('enroll');
        setEnrollBusy(true);
        try {
            const { data, error } = await supabase.auth.mfa.enroll({
                factorType: 'totp',
                friendlyName: 'Authenticator App',
            });
            if (error) throw error;
            setEnrollFactorId(data.id);
            setEnrollQr(data.totp.qr_code);
            setEnrollSecret(data.totp.secret);
            setMfaView('enrolling');
        } catch (err: unknown) {
            setEnrollError((err as Error).message || 'Failed to start enrollment');
            setMfaView('status');
        } finally {
            setEnrollBusy(false);
        }
    };

    // Verify enrollment code + generate backup codes
    const handleVerifyEnroll = async () => {
        if (enrollCode.length !== 6) { setEnrollError('Enter the 6-digit code'); return; }
        setEnrollBusy(true);
        setEnrollError('');
        try {
            const { data: ch, error: chErr } = await supabase.auth.mfa.challenge({ factorId: enrollFactorId });
            if (chErr) throw chErr;
            const { error: vErr } = await supabase.auth.mfa.verify({
                factorId: enrollFactorId,
                challengeId: ch.id,
                code: enrollCode,
            });
            if (vErr) throw vErr;

            // Generate backup codes after successful enrollment
            const { data: { user } } = await supabase.auth.getUser();
            if (user) {
                const codes = await backupCodeService.generate(user.id);
                if (codes) {
                    setBackupCodes(codes);
                    setMfaView('backup_codes');
                    await loadMfaFactors();
                    return; // Don't go to status yet — show codes first
                }
            }

            toast.success('Two-Factor Authentication enabled!');
            setMfaView('status');
            setEnrollCode('');
            await loadMfaFactors();
        } catch (err: unknown) {
            setEnrollError((err as Error).message || 'Invalid code — try again');
        } finally {
            setEnrollBusy(false);
        }
    };

    // ── Unenroll verification ──────────────────────────────────────────────
    const handleStartUnenroll = () => {
        setUnenrollError('');
        setUnenrollPassword('');
        setUnenrollTotpCode('');
        // Default to TOTP if 2FA is enabled (user has authenticator), password otherwise
        setUnenrollMethod(mfaFactors.length > 0 ? 'totp' : 'password');
        setMfaView('unenroll_verify');
    };

    const handleUnenrollVerify = async () => {
        setEnrollBusy(true);
        setUnenrollError('');
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error('Not authenticated');

            if (unenrollMethod === 'password') {
                // Verify password
                if (!unenrollPassword) { setUnenrollError('Enter your password'); return; }
                if (!user.email) throw new Error('No email on account');
                const { error: signInErr } = await supabase.auth.signInWithPassword({
                    email: user.email,
                    password: unenrollPassword,
                });
                if (signInErr) { setUnenrollError('Incorrect password'); return; }
            } else {
                // Verify TOTP code
                if (unenrollTotpCode.length !== 6) { setUnenrollError('Enter the 6-digit code'); return; }
                const factor = mfaFactors[0];
                if (!factor) throw new Error('No TOTP factor found');
                const { data: ch, error: chErr } = await supabase.auth.mfa.challenge({ factorId: factor.id });
                if (chErr) throw chErr;
                const { error: vErr } = await supabase.auth.mfa.verify({
                    factorId: factor.id,
                    challengeId: ch.id,
                    code: unenrollTotpCode,
                });
                if (vErr) { setUnenrollError('Invalid code — try again'); return; }
            }

            // Verified — now unenroll
            const factor = mfaFactors[0];
            if (!factor) throw new Error('No factor to unenroll');
            const { error: unErr } = await supabase.auth.mfa.unenroll({ factorId: factor.id });
            if (unErr) throw unErr;

            // Clean up custom tables
            await backupCodeService.cleanupUserData(user.id);
            await supabase.auth.refreshSession();

            toast.success('Two-Factor Authentication disabled');
            setMfaView('status');
            await loadMfaFactors();
        } catch (err: unknown) {
            setUnenrollError((err as Error).message || 'Failed to disable 2FA');
        } finally {
            setEnrollBusy(false);
        }
    };

    // ── Backup code actions ────────────────────────────────────────────────
    const handleCopyCodes = async () => {
        await navigator.clipboard.writeText(backupCodes.join('\n'));
        setCodesCopied(true);
        setTimeout(() => setCodesCopied(false), 2000);
    };

    const handleDownloadCodes = () => {
        const content = [
            'Vyxel Flow — Backup Recovery Codes',
            '====================================',
            '',
            'Store these codes in a safe place.',
            'Each code can only be used once.',
            'If you lose your authenticator, use a code to sign in.',
            '',
            ...backupCodes.map((c, i) => `  ${i + 1}. ${c}`),
            '',
            `Generated: ${new Date().toLocaleString()}`,
        ].join('\n');

        const blob = new Blob([content], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'vyxel-backup-codes.txt';
        a.click();
        URL.revokeObjectURL(url);
    };

    const handleSendCodesEmail = async () => {
        setSendingEmail(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user?.email) { toast.error('No email on file'); return; }
            const ok = await backupCodeService.sendToEmail(user.email, backupCodes);
            if (ok) toast.success('Backup codes sent to your email');
            else toast.error('Failed to send email');
        } catch {
            toast.error('Failed to send email');
        } finally {
            setSendingEmail(false);
        }
    };

    const handleRegenerateCodes = async () => {
        setRegenerating(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;
            const codes = await backupCodeService.generate(user.id);
            if (codes) {
                setBackupCodes(codes);
                setCodesCopied(false);
                setMfaView('backup_codes');
                await loadMfaFactors();
                toast.success('New backup codes generated');
            }
        } catch {
            toast.error('Failed to regenerate codes');
        } finally {
            setRegenerating(false);
        }
    };

    const handleDoneWithCodes = () => {
        setBackupCodes([]);
        setMfaView('status');
    };

    const copySecret = async () => {
        await navigator.clipboard.writeText(enrollSecret);
        setSecretCopied(true);
        setTimeout(() => setSecretCopied(false), 2000);
    };

    // Detect auth provider on mount
    useEffect(() => {
        const detectAuthProvider = async () => {
            try {
                const { data: { user } } = await supabase.auth.getUser();
                if (!user) {
                    setAuthProvider('unknown');
                    return;
                }

                const identities = user.identities || [];
                const hasGoogleIdentity = identities.some(
                    (identity) => identity.provider === 'google'
                );
                const hasEmailIdentity = identities.some(
                    (identity) => identity.provider === 'email'
                );

                if (hasGoogleIdentity && !hasEmailIdentity) {
                    setAuthProvider('google');
                } else {
                    setAuthProvider('email');
                }
            } catch (error) {
                console.error('Error detecting auth provider:', error);
                setAuthProvider('unknown');
            } finally {
                setLoadingProvider(false);
            }
        };

        detectAuthProvider();
    }, []);

    const validatePassword = (password: string): string | null => {
        if (password.length < 8) return 'Password must be at least 8 characters';
        if (!/[A-Z]/.test(password)) return 'Password must contain at least one uppercase letter';
        if (!/[a-z]/.test(password)) return 'Password must contain at least one lowercase letter';
        if (!/[0-9]/.test(password)) return 'Password must contain at least one number';
        return null;
    };

    const handlePasswordChange = async () => {
        if (passwordData.newPassword !== passwordData.confirmPassword) {
            toast.error('Passwords do not match');
            return;
        }

        const validationError = validatePassword(passwordData.newPassword);
        if (validationError) {
            toast.error(validationError);
            return;
        }

        if ((authProvider === 'email' || authProvider === 'unknown') && !passwordData.currentPassword) {
            toast.error('Please enter your current password');
            return;
        }

        setChangingPassword(true);
        try {
            if (authProvider === 'email' || authProvider === 'unknown') {
                const { data: { user } } = await supabase.auth.getUser();
                if (!user?.email) throw new Error('User email not found');

                const { error: signInError } = await supabase.auth.signInWithPassword({
                    email: user.email,
                    password: passwordData.currentPassword,
                });

                if (signInError) {
                    toast.error('Current password is incorrect');
                    setChangingPassword(false);
                    return;
                }
            }

            const { error } = await supabase.auth.updateUser({
                password: passwordData.newPassword
            });

            if (error) throw error;

            toast.success(
                authProvider === 'google'
                    ? 'Password created successfully! You can now login with email too.'
                    : 'Password updated successfully'
            );
            setPasswordData({ currentPassword: '', newPassword: '', confirmPassword: '' });
        } catch (error: any) {
            console.error('Password change error:', error);
            toast.error(error.message || 'Failed to update password');
        } finally {
            setChangingPassword(false);
        }
    };

    const renderPasswordSection = () => {
        if (loadingProvider) {
            return (
                <div className="flex flex-col gap-6 w-full max-w-md ml-7 mt-8">
                    <div className="h-20 bg-white/5 rounded-xl border border-white/[0.04] p-4 flex items-center gap-4 shadow-sm animate-pulse">
                        <div className="w-10 h-10 rounded-xl bg-white/5 shrink-0" />
                        <div className="flex flex-col gap-2 w-full">
                            <div className="w-40 h-4 bg-white/5 rounded-md" />
                            <div className="w-full h-3 bg-white/5 rounded-md" />
                        </div>
                    </div>
                    <div className="flex flex-col gap-2 relative mt-4">
                        <div className="w-32 h-4 bg-white/5 rounded-md ml-11" />
                        <div className="h-12 bg-white/5 rounded-lg w-full" />
                    </div>
                    <div className="flex flex-col gap-2 relative mt-2">
                        <div className="w-32 h-4 bg-white/5 rounded-md ml-11" />
                        <div className="h-12 bg-white/5 rounded-lg w-full" />
                    </div>
                </div>
            );
        }

        const isGoogleOnly = authProvider === 'google';

        return (
            <div className="space-y-4 max-w-md ml-7">
                {isGoogleOnly && (
                    <div className="flex items-start gap-3 p-4 rounded-xl bg-blue-500/10 border border-blue-500/20">
                        <AlertCircle className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
                        <div>
                            <p className="text-sm font-medium text-blue-400">Google Account Detected</p>
                            <p className="text-xs text-blue-400/70 mt-1">
                                You signed up with Google. Create a password below to also enable email login.
                            </p>
                        </div>
                    </div>
                )}

                {!isGoogleOnly && (
                    <div className="space-y-2">
                        <label className="text-xs font-bold text-neutral-400 uppercase tracking-wider">
                            Current Password
                        </label>
                        <div className="relative">
                            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                            <input
                                type="password"
                                name="current_password_field"
                                value={passwordData.currentPassword}
                                onChange={(e) => setPasswordData(prev => ({ ...prev, currentPassword: e.target.value }))}
                                className="w-full bg-[#1c1c1f] border border-white/[0.04] rounded-xl py-2.5 pl-10 pr-4 text-sm text-white focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 outline-none transition-all"
                                placeholder="Enter current password"
                                autoComplete="off"
                                data-form-type="other"
                                data-lpignore="true"
                                data-1p-ignore
                            />
                        </div>
                    </div>
                )}

                <div className="space-y-2">
                    <label className="text-xs font-bold text-neutral-400 uppercase tracking-wider">
                        {isGoogleOnly ? 'Create Password' : 'New Password'}
                    </label>
                    <div className="relative">
                        <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                        <input
                            type="password"
                            name="new_password_field"
                            value={passwordData.newPassword}
                            onChange={(e) => setPasswordData(prev => ({ ...prev, newPassword: e.target.value }))}
                            className="w-full bg-[#1c1c1f] border border-white/[0.04] rounded-xl py-2.5 pl-10 pr-4 text-sm text-white focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 outline-none transition-all"
                            placeholder="••••••••"
                            autoComplete="off"
                            data-form-type="other"
                            data-lpignore="true"
                            data-1p-ignore
                        />
                    </div>
                    <p className="text-[10px] text-neutral-500">
                        Min 8 characters, 1 uppercase, 1 lowercase, 1 number
                    </p>
                </div>

                <div className="space-y-2">
                    <label className="text-xs font-bold text-neutral-400 uppercase tracking-wider">
                        Confirm Password
                    </label>
                    <div className="relative">
                        <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                        <input
                            type="password"
                            name="confirm_password_field"
                            value={passwordData.confirmPassword}
                            onChange={(e) => setPasswordData(prev => ({ ...prev, confirmPassword: e.target.value }))}
                            className="w-full bg-[#1c1c1f] border border-white/[0.04] rounded-xl py-2.5 pl-10 pr-4 text-sm text-white focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 outline-none transition-all"
                            placeholder="••••••••"
                            autoComplete="off"
                            data-form-type="other"
                            data-lpignore="true"
                            data-1p-ignore
                        />
                    </div>
                </div>

                <button
                    onClick={handlePasswordChange}
                    disabled={changingPassword || !passwordData.newPassword || !passwordData.confirmPassword || (!isGoogleOnly && !passwordData.currentPassword)}
                    className="px-5 py-2.5 rounded-xl bg-blue-600 text-white font-bold text-sm hover:bg-blue-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                >
                    {changingPassword ? (
                        <CrystalLoader size={20} />
                    ) : (
                        <Shield className="w-4 h-4" />
                    )}
                    {isGoogleOnly ? 'Create Password' : 'Update Password'}
                </button>
            </div>
        );
    };

    return (
        <div className="space-y-6">
            {/* Password Management */}
            <Card className="bg-[#141416] border border-white/[0.04] shadow-sm">
                <CardContent className="p-4 sm:p-6 md:p-8">
                    <h3 className="text-base sm:text-lg font-bold text-white mb-1 flex items-center gap-2">
                        <KeyRound className="w-5 h-5 text-blue-500" />
                        Password Management
                    </h3>
                    <p className="text-sm text-neutral-400 mb-6 ml-7">
                        {authProvider === 'google'
                            ? 'Create a password to enable email login alongside Google.'
                            : 'Ensure your account is secure with a strong password.'
                        }
                    </p>

                    {renderPasswordSection()}
                </CardContent>
            </Card>

            {/* Two-Factor Authentication */}
            <Card className="bg-[#141416] border border-white/[0.04] shadow-sm">
                <CardContent className="p-4 sm:p-6 md:p-8">
                    <h3 className="text-base sm:text-lg font-bold text-white mb-1 flex items-center gap-2">
                        <Smartphone className="w-5 h-5 text-purple-500" />
                        Two-Factor Authentication
                    </h3>
                    <p className="text-sm text-neutral-400 mb-6 ml-7">
                        Add an extra layer of security with a TOTP authenticator app.
                    </p>

                    {mfaLoading ? (
                        <div className="flex items-center gap-2 ml-7 text-sm text-neutral-500">
                            <Loader2 className="w-4 h-4 animate-spin" /> Loading 2FA status…
                        </div>
                    ) : mfaView === 'status' ? (
                        <div className="ml-7 space-y-4">
                            {mfaFactors.length > 0 ? (
                                <div className="space-y-3">
                                    {/* 2FA Enabled status card */}
                                    <div className="flex items-start justify-between p-4 rounded-xl bg-emerald-500/5 border border-emerald-500/15">
                                        <div className="flex items-center gap-3">
                                            <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400">
                                                <ShieldCheck className="w-4 h-4" />
                                            </div>
                                            <div>
                                                <p className="text-sm font-bold text-white">2FA is Enabled</p>
                                                <p className="text-xs text-neutral-500 mt-0.5">
                                                    {mfaFactors[0].friendly_name ?? 'Authenticator App'}
                                                </p>
                                            </div>
                                        </div>
                                        <button
                                            onClick={handleStartUnenroll}
                                            disabled={enrollBusy}
                                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-red-400 bg-red-500/10 border border-red-500/20 hover:bg-red-500/15 transition-colors disabled:opacity-50"
                                        >
                                            {enrollBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <ShieldOff className="w-3 h-3" />}
                                            Disable 2FA
                                        </button>
                                    </div>

                                    {/* Backup codes status */}
                                    <div className="flex items-center justify-between p-3 rounded-xl bg-white/[0.03] border border-white/[0.06]">
                                        <div className="flex items-center gap-3">
                                            <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400">
                                                <Key className="w-4 h-4" />
                                            </div>
                                            <div>
                                                <p className="text-sm font-medium text-white">Backup Codes</p>
                                                <p className="text-xs text-neutral-500">
                                                    {backupCodesRemaining} of {8} remaining
                                                </p>
                                            </div>
                                        </div>
                                        <button
                                            onClick={handleRegenerateCodes}
                                            disabled={regenerating}
                                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-amber-300 bg-amber-500/10 border border-amber-500/20 hover:bg-amber-500/15 transition-colors disabled:opacity-50"
                                        >
                                            {regenerating ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                                            Regenerate
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <div className="flex items-start justify-between p-4 rounded-xl bg-white/[0.03] border border-white/[0.06]">
                                    <div className="flex items-center gap-3">
                                        <div className="p-2 rounded-lg bg-neutral-800 text-neutral-400">
                                            <Shield className="w-4 h-4" />
                                        </div>
                                        <div>
                                            <p className="text-sm font-bold text-white">2FA is Disabled</p>
                                            <p className="text-xs text-neutral-500 mt-0.5">Your account is only protected by a password.</p>
                                        </div>
                                    </div>
                                    <button
                                        onClick={handleStartEnroll}
                                        disabled={enrollBusy}
                                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-purple-300 bg-purple-500/10 border border-purple-500/20 hover:bg-purple-500/15 transition-colors disabled:opacity-50"
                                    >
                                        {enrollBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Smartphone className="w-3 h-3" />}
                                        Enable 2FA
                                    </button>
                                </div>
                            )}
                        </div>
                    ) : mfaView === 'enroll' ? (
                        <div className="ml-7 flex items-center gap-2 text-sm text-neutral-500">
                            <Loader2 className="w-4 h-4 animate-spin" /> Preparing enrollment…
                        </div>

                    /* ── Unenroll Verification ── */
                    ) : mfaView === 'unenroll_verify' ? (
                        <div className="ml-7 space-y-5 max-w-sm">
                            <div className="flex items-start gap-3 p-4 rounded-xl bg-red-500/5 border border-red-500/15">
                                <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                                <div>
                                    <p className="text-sm font-medium text-red-300">Verify to disable 2FA</p>
                                    <p className="text-xs text-neutral-500 mt-1">Confirm your identity before disabling two-factor authentication.</p>
                                </div>
                            </div>

                            {/* Method toggle */}
                            <div className="flex gap-2">
                                <button
                                    onClick={() => { setUnenrollMethod('totp'); setUnenrollError(''); }}
                                    className={`flex-1 py-2 rounded-lg text-xs font-bold border transition-colors ${
                                        unenrollMethod === 'totp'
                                            ? 'bg-purple-500/15 border-purple-500/30 text-purple-300'
                                            : 'bg-white/[0.03] border-white/[0.06] text-neutral-500 hover:text-white'
                                    }`}
                                >
                                    Authenticator Code
                                </button>
                                <button
                                    onClick={() => { setUnenrollMethod('password'); setUnenrollError(''); }}
                                    className={`flex-1 py-2 rounded-lg text-xs font-bold border transition-colors ${
                                        unenrollMethod === 'password'
                                            ? 'bg-blue-500/15 border-blue-500/30 text-blue-300'
                                            : 'bg-white/[0.03] border-white/[0.06] text-neutral-500 hover:text-white'
                                    }`}
                                >
                                    Password
                                </button>
                            </div>

                            {/* TOTP code input */}
                            {unenrollMethod === 'totp' && (
                                <div className="space-y-2">
                                    <label className="text-xs font-bold text-neutral-400 uppercase tracking-wider">
                                        6-digit code from authenticator
                                    </label>
                                    <input
                                        type="text"
                                        inputMode="numeric"
                                        maxLength={6}
                                        value={unenrollTotpCode}
                                        onChange={(e) => setUnenrollTotpCode(e.target.value.replace(/\D/g, ''))}
                                        className="w-full bg-[#1c1c1f] border border-white/[0.04] rounded-xl py-2.5 px-4 text-sm text-white tracking-[0.4em] text-center focus:ring-2 focus:ring-red-500/50 focus:border-red-500 outline-none transition-all"
                                        placeholder="000000"
                                    />
                                </div>
                            )}

                            {/* Password input */}
                            {unenrollMethod === 'password' && (
                                <div className="space-y-2">
                                    <label className="text-xs font-bold text-neutral-400 uppercase tracking-wider">
                                        Current password
                                    </label>
                                    <div className="relative">
                                        <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                                        <input
                                            type="password"
                                            value={unenrollPassword}
                                            onChange={(e) => setUnenrollPassword(e.target.value)}
                                            className="w-full bg-[#1c1c1f] border border-white/[0.04] rounded-xl py-2.5 pl-10 pr-4 text-sm text-white focus:ring-2 focus:ring-red-500/50 focus:border-red-500 outline-none transition-all"
                                            placeholder="Enter your password"
                                        />
                                    </div>
                                </div>
                            )}

                            {unenrollError && (
                                <p className="text-xs text-red-400 flex items-center gap-1">
                                    <AlertCircle className="w-3 h-3" />{unenrollError}
                                </p>
                            )}

                            <div className="flex items-center gap-3">
                                <button
                                    onClick={handleUnenrollVerify}
                                    disabled={enrollBusy || (unenrollMethod === 'totp' ? unenrollTotpCode.length !== 6 : !unenrollPassword)}
                                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 text-white font-bold text-sm hover:bg-red-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    {enrollBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldOff className="w-4 h-4" />}
                                    Disable 2FA
                                </button>
                                <button
                                    onClick={() => setMfaView('status')}
                                    className="text-xs text-neutral-500 hover:text-white transition-colors"
                                >
                                    Cancel
                                </button>
                            </div>
                        </div>

                    /* ── Backup Codes Display ── */
                    ) : mfaView === 'backup_codes' ? (
                        <div className="ml-7 space-y-5 max-w-sm">
                            <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-500/5 border border-amber-500/15">
                                <Key className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                                <div>
                                    <p className="text-sm font-medium text-amber-300">Save your backup codes</p>
                                    <p className="text-xs text-neutral-500 mt-1">
                                        Each code can be used once to sign in if you lose your authenticator. You won't see them again.
                                    </p>
                                </div>
                            </div>

                            {/* Codes grid */}
                            <div className="grid grid-cols-2 gap-2">
                                {backupCodes.map((code, i) => (
                                    <div
                                        key={i}
                                        className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#1c1c1f] border border-white/[0.06] font-mono text-xs text-white"
                                    >
                                        <span className="text-neutral-600 text-[10px] w-4">{i + 1}.</span>
                                        <span className="select-all">{code}</span>
                                    </div>
                                ))}
                            </div>

                            {/* Action buttons */}
                            <div className="flex flex-wrap gap-2">
                                <button
                                    onClick={handleCopyCodes}
                                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-white bg-white/[0.06] border border-white/[0.08] hover:bg-white/[0.1] transition-colors"
                                >
                                    {codesCopied ? <CheckCheck className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                                    {codesCopied ? 'Copied!' : 'Copy All'}
                                </button>
                                <button
                                    onClick={handleDownloadCodes}
                                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-white bg-white/[0.06] border border-white/[0.08] hover:bg-white/[0.1] transition-colors"
                                >
                                    <Download className="w-3.5 h-3.5" /> Download
                                </button>
                                <button
                                    onClick={handleSendCodesEmail}
                                    disabled={sendingEmail}
                                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-white bg-white/[0.06] border border-white/[0.08] hover:bg-white/[0.1] transition-colors disabled:opacity-50"
                                >
                                    {sendingEmail ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
                                    {sendingEmail ? 'Sending…' : 'Email Me'}
                                </button>
                            </div>

                            <button
                                onClick={handleDoneWithCodes}
                                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-sm hover:bg-emerald-500 transition-colors"
                            >
                                <CheckCircle2 className="w-4 h-4" />
                                I've saved my codes
                            </button>
                        </div>

                    /* ── Enrolling (QR + verification) ── */
                    ) : (
                        <div className="ml-7 space-y-5 max-w-sm">
                            <p className="text-sm text-neutral-400">
                                Scan this QR code with your authenticator app (Google Authenticator, Authy, 1Password…)
                            </p>

                            {enrollQr && (
                                <div className="p-3 rounded-xl bg-white inline-block">
                                    <img src={enrollQr} alt="TOTP QR Code" className="w-40 h-40" />
                                </div>
                            )}

                            <div className="space-y-1">
                                <p className="text-xs text-neutral-500">Can't scan? Enter this secret manually:</p>
                                <div className="flex items-center gap-2 p-2 rounded-lg bg-[#1c1c1f] border border-white/[0.06] font-mono text-xs text-white break-all">
                                    <span className="flex-1 select-all">{enrollSecret}</span>
                                    <button onClick={copySecret} className="shrink-0 text-neutral-400 hover:text-white transition-colors">
                                        {secretCopied ? <CheckCheck className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                                    </button>
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label className="text-xs font-bold text-neutral-400 uppercase tracking-wider">
                                    Enter 6-digit code
                                </label>
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    maxLength={6}
                                    value={enrollCode}
                                    onChange={(e) => setEnrollCode(e.target.value.replace(/\D/g, ''))}
                                    className="w-full bg-[#1c1c1f] border border-white/[0.04] rounded-xl py-2.5 px-4 text-sm text-white tracking-[0.4em] text-center focus:ring-2 focus:ring-purple-500/50 focus:border-purple-500 outline-none transition-all"
                                    placeholder="000000"
                                />
                                {enrollError && (
                                    <p className="text-xs text-red-400 flex items-center gap-1">
                                        <AlertCircle className="w-3 h-3" />{enrollError}
                                    </p>
                                )}
                            </div>

                            <div className="flex items-center gap-3">
                                <button
                                    onClick={handleVerifyEnroll}
                                    disabled={enrollBusy || enrollCode.length !== 6}
                                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-purple-600 text-white font-bold text-sm hover:bg-purple-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    {enrollBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                                    Verify & Enable
                                </button>
                                <button
                                    onClick={() => setMfaView('status')}
                                    className="text-xs text-neutral-500 hover:text-white transition-colors"
                                >
                                    Cancel
                                </button>
                            </div>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Active Sessions */}
            <Card className="bg-[#141416] border border-white/[0.04] shadow-sm">
                <CardContent className="p-4 sm:p-6 md:p-8">
                    <h3 className="text-base sm:text-lg font-bold text-white mb-1 flex items-center gap-2">
                        <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                        Active Sessions
                    </h3>
                    <p className="text-sm text-neutral-400 mb-4 ml-7">
                        View your current session and device information.
                    </p>

                    <div className="ml-7 space-y-3">
                        <div className="flex items-center justify-between p-3 rounded-xl bg-[#1c1c1f]/50 border border-white/[0.04]">
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-500">
                                    <Shield className="w-4 h-4" />
                                </div>
                                <div>
                                    <div className="text-sm font-bold text-white">Current Session</div>
                                    <div className="text-xs text-neutral-500">
                                        {navigator.userAgent.includes('Chrome') ? 'Chrome' :
                                            navigator.userAgent.includes('Firefox') ? 'Firefox' :
                                                navigator.userAgent.includes('Safari') ? 'Safari' : 'Browser'}
                                        {' • '}
                                        {navigator.platform}
                                    </div>
                                </div>
                            </div>
                            <div className="text-xs font-bold text-emerald-500 px-2 py-1 bg-emerald-500/10 rounded">
                                Active Now
                            </div>
                        </div>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
};

export default SecurityTab;
