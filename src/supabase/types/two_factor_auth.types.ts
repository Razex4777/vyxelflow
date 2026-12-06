// Types for Two-Factor Authentication (2FA)
export interface TwoFactorAuth {
    id: string;
    user_id: string;
    secret: string;
    enabled: boolean;
    created_at: string;
    updated_at: string;
}

export interface TwoFactorAuthInsert {
    user_id: string;
    secret: string;
    enabled: boolean;
}

export interface TwoFactorAuthUpdate {
    enabled?: boolean;
    secret?: string;
}

export interface BackupCode {
    id: string;
    user_id: string;
    code_hash: string;
    used: boolean;
    used_at: string | null;
    created_at: string;
}

export interface BackupCodeInsert {
    user_id: string;
    code_hash: string;
    used: boolean;
}

export interface TwoFactorSetupResponse {
    secret: string;
    qrCode: string;
    backupCodes: string[];
}

export interface VerifyCodeResponse {
    success: boolean;
    message?: string;
    requiresBackupCode?: boolean;
}
