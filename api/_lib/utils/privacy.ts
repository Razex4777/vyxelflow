/**
 * Privacy Utilities
 * Centralized helpers for masking sensitive data in logs
 */

/**
 * Masks a PSID (Page-Scoped ID) for privacy-safe logging
 * Shows only the last 4 characters, replaces rest with asterisks
 * @example maskPsid('1234567890123456') => '************3456'
 */
export function maskPsid(psid: string): string {
    if (!psid || psid.length <= 4) return '****';
    const visibleChars = 4;
    const masked = '*'.repeat(psid.length - visibleChars);
    return masked + psid.slice(-visibleChars);
}

/**
 * Masks any sensitive ID for logging
 * @example maskId('abc123def456', 3) => '*********456'
 */
export function maskId(id: string, visibleChars = 4): string {
    if (!id || id.length <= visibleChars) return '*'.repeat(visibleChars);
    const masked = '*'.repeat(id.length - visibleChars);
    return masked + id.slice(-visibleChars);
}
