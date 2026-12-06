/**
 * Backup Code Service for Supabase Auth MFA
 * ===========================================
 * Manages backup codes for the Supabase Auth MFA (TOTP) system.
 * The custom `two_factor_auth` table is NOT used — Supabase Auth
 * handles TOTP enrollment/verification directly. This module only
 * manages the `backup_codes` table for recovery codes.
 */

import { supabase } from './core';

const BACKUP_CODE_COUNT = 8;
const BACKUP_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

// ─── Crypto helpers ──────────────────────────────────────────────

async function hashCode(code: string): Promise<string> {
    const encoder = new TextEncoder();
    const data = encoder.encode(code);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

function generateBackupCodes(count: number = BACKUP_CODE_COUNT): string[] {
    const codes: string[] = [];
    for (let i = 0; i < count; i++) {
        const array = new Uint8Array(8);
        crypto.getRandomValues(array);
        let code = '';
        for (let j = 0; j < 8; j++) {
            code += BACKUP_CODE_CHARS[array[j] % BACKUP_CODE_CHARS.length];
        }
        codes.push(`${code.slice(0, 4)}-${code.slice(4)}`);
    }
    return codes;
}

// ─── Public API ──────────────────────────────────────────────────

export const backupCodeService = {
    /**
     * Generate and store backup codes for the current user.
     * Deletes any existing unused codes first. Returns plain-text codes
     * (only shown once after generation).
     */
    async generate(userId: string): Promise<string[] | null> {
        try {
            if (!supabase) return null;

            const codes = generateBackupCodes();
            const hashedCodes = await Promise.all(codes.map(c => hashCode(c)));

            // Delete old backup codes
            await supabase
                .from('backup_codes' as any)
                .delete()
                .eq('user_id', userId);

            // Insert new hashed codes
            const records = hashedCodes.map(code_hash => ({
                user_id: userId,
                code_hash,
                used: false,
            }));

            const { error } = await supabase
                .from('backup_codes' as any)
                .insert(records as any);

            if (error) throw error;
            return codes;
        } catch (err) {
            console.error('[BackupCodes] Generate failed:', err);
            return null;
        }
    },

    /**
     * Verify a backup code during login.
     * If valid, marks the code as used and returns true.
     */
    async verify(userId: string, code: string): Promise<boolean> {
        try {
            if (!supabase) return false;

            const codeHash = await hashCode(code);
            const { data, error } = await supabase
                .from('backup_codes' as any)
                .select('id')
                .eq('user_id', userId)
                .eq('code_hash', codeHash)
                .eq('used', false)
                .single();

            if (error || !data) return false;

            // Mark as used
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            ;(supabase.from('backup_codes') as any)
                .update({ used: true, used_at: new Date().toISOString() })
                .eq('id', (data as any).id);

            return true;
        } catch (err) {
            console.error('[BackupCodes] Verify failed:', err);
            return false;
        }
    },

    /**
     * Get the count of remaining (unused) backup codes.
     */
    async getRemainingCount(userId: string): Promise<number> {
        try {
            if (!supabase) return 0;

            const { count, error } = await supabase
                .from('backup_codes' as any)
                .select('*', { count: 'exact', head: true })
                .eq('user_id', userId)
                .eq('used', false);

            if (error) return 0;
            return count ?? 0;
        } catch {
            return 0;
        }
    },

    /**
     * Clean up all 2FA-related custom table data for a user.
     * Call this after unenrolling from Supabase Auth MFA.
     */
    async cleanupUserData(userId: string): Promise<void> {
        try {
            if (!supabase) return;

            await supabase
                .from('backup_codes' as any)
                .delete()
                .eq('user_id', userId);

            await supabase
                .from('two_factor_auth' as any)
                .delete()
                .eq('user_id', userId);
        } catch (err) {
            console.error('[BackupCodes] Cleanup failed:', err);
        }
    },

    /**
     * Send backup codes to user's email via the API proxy.
     * Routes through /api/utils (which uses service_role) — the Edge Function
     * requires service_role auth which the frontend can't provide directly.
     */
    async sendToEmail(userEmail: string, codes: string[]): Promise<boolean> {
        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) return false;

            const response = await fetch('/api/utils?action=send-backup-codes', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${session.access_token}`,
                },
                body: JSON.stringify({ user_email: userEmail, backup_codes: codes }),
            });

            return response.ok;
        } catch (err) {
            console.error('[BackupCodes] Email send failed:', err);
            return false;
        }
    },
};
