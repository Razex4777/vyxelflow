export interface MessengerUser {
    id: string;                    // UUID
    psid: string;                  // Messenger Platform-Specific ID
    page_id: string;               // Facebook Page ID
    name: string | null;           // User's display name
    profile_pic: string | null;    // User's profile picture URL
    created_at: string;            // Timestamp when user was first seen
    updated_at: string;            // Timestamp when user profile was last updated
}

export interface MessengerUserInsert {
    psid: string;
    page_id: string;
    name?: string | null;
    profile_pic?: string | null;
}

export interface MessengerUserUpdate {
    name?: string | null;
    profile_pic?: string | null;
}
