/**
 * Voice Personas service — read side of the Adaptive Voice Persona feature.
 * The webhook (service role) writes fingerprint + overlay; the dashboard
 * only reads them (RLS: page owner, select-only).
 */
import { supabase } from './core/client';
import type { AdaptivePersonaIntensity } from './types/protocols.types';

export type { AdaptivePersonaIntensity };

/** Structured style fingerprint of one customer, produced by the analyzer */
export interface VoicePersonaFingerprint {
    formality: 'formal' | 'neutral' | 'casual';
    emoji_usage: 'none' | 'light' | 'heavy';
    message_length: 'short' | 'medium' | 'long';
    dialect: string;
    energy: 'calm' | 'neutral' | 'energetic';
    patience: 'patient' | 'neutral' | 'impatient';
    summary: string;
}

export interface VoicePersona {
    id: string;
    page_id: string;
    user_sender_id: string;
    fingerprint: VoicePersonaFingerprint | null;
    overlay: { director_notes: string; scene?: string; sample_context?: string } | null;
    messages_since_update: number;
    analyzed_message_count: number;
    created_at: string;
    updated_at: string;
}

export const voicePersonasService = {
    /** Fetch the adaptive persona for one customer (null = not analyzed yet) */
    async getPersona(pageId: string, userSenderId: string): Promise<VoicePersona | null> {
        const { data, error } = await supabase
            .from('voice_personas')
            .select('*')
            .eq('page_id', pageId)
            .eq('user_sender_id', userSenderId)
            .maybeSingle();

        if (error) {
            console.error('[DB] getPersona error:', error.message);
            return null;
        }
        return data as VoicePersona | null;
    },
};
