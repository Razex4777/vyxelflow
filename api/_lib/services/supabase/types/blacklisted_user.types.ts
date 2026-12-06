export interface BlacklistedUser {
    id: string;
    page_id: string;
    user_psid: string;
    reason: string | null;
    blacklisted_by: string | null;
    created_at: string;
}

export interface BlacklistedUserInsert {
    page_id: string;
    user_psid: string;
    reason?: string | null;
}
