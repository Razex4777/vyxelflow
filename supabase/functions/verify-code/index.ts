import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-client-info, apikey',
    'Content-Type': 'application/json',
}

Deno.serve(async (req) => {
    // Handle CORS preflight
    if (req.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: CORS_HEADERS })
    }

    try {
        // Validate env vars inside handler — fail gracefully, not at module level
        const supabaseUrl = Deno.env.get('SUPABASE_URL')
        const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

        if (!supabaseUrl || !supabaseServiceKey) {
            console.error('[verify-code] Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY')
            return new Response(
                JSON.stringify({ error: 'Server configuration error' }),
                { status: 500, headers: CORS_HEADERS }
            )
        }

        const supabase = createClient(supabaseUrl, supabaseServiceKey)

        let body: { email?: string; code?: string; sessionToken?: string; password?: string };
        try {
            body = await req.json();
        } catch {
            return new Response(
                JSON.stringify({ error: 'Invalid JSON in request body' }),
                { status: 400, headers: CORS_HEADERS }
            );
        }
        const { email, code, sessionToken, password } = body;

        if (!email || !code || !sessionToken) {
            return new Response(
                JSON.stringify({ error: 'Email, code, and session token are required' }),
                { status: 400, headers: CORS_HEADERS }
            )
        }

        if (!password) {
            return new Response(
                JSON.stringify({ error: 'Password is required' }),
                { status: 400, headers: CORS_HEADERS }
            )
        }

        const { data: pending, error: fetchError } = await supabase
            .from('pending_registrations')
            .select('*')
            .eq('email', email.toLowerCase())
            .single()

        if (fetchError || !pending) {
            return new Response(
                JSON.stringify({ error: 'No pending registration found' }),
                { status: 404, headers: CORS_HEADERS }
            )
        }

        if (pending.session_token !== sessionToken) {
            return new Response(
                JSON.stringify({ error: 'Invalid session' }),
                { status: 401, headers: CORS_HEADERS }
            )
        }

        if (new Date(pending.expires_at) < new Date()) {
            await supabase.from('pending_registrations').delete().eq('email', email.toLowerCase())
            return new Response(
                JSON.stringify({ error: 'Code expired. Please register again.' }),
                { status: 400, headers: CORS_HEADERS }
            )
        }

        const MAX_ATTEMPTS = 3
        if (pending.attempts >= MAX_ATTEMPTS) {
            await supabase.from('pending_registrations').delete().eq('email', email.toLowerCase())
            return new Response(
                JSON.stringify({ error: 'Too many failed attempts. Please register again.' }),
                { status: 400, headers: CORS_HEADERS }
            )
        }

        if (pending.verification_code !== code) {
            const { error: updateError } = await supabase
                .from('pending_registrations')
                .update({ attempts: pending.attempts + 1 })
                .eq('email', email.toLowerCase())

            if (updateError) {
                console.error('[verify-code] Failed to increment attempts:', updateError);
                return new Response(
                    JSON.stringify({ error: 'Internal server error' }),
                    { status: 500, headers: CORS_HEADERS }
                );
            }

            const attemptsLeft = MAX_ATTEMPTS - (pending.attempts + 1)
            return new Response(
                JSON.stringify({
                    error: 'Invalid code',
                    attemptsLeft
                }),
                { status: 400, headers: CORS_HEADERS }
            )
        }

        // CODE VERIFIED — verify password integrity against stored hash
        // The password was hashed with SHA-256(password + sessionToken) during registration
        const passwordBuffer = new TextEncoder().encode(password + sessionToken)
        const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', passwordBuffer)
        const hashArray = Array.from(new Uint8Array(hashBuffer))
        const computedHash = hashArray.map(b => b.toString(16).padStart(2, '0')).join('')

        if (computedHash !== pending.password_hash) {
            return new Response(
                JSON.stringify({ error: 'Password verification failed. Please register again.' }),
                { status: 400, headers: CORS_HEADERS }
            )
        }

        // Create user in auth.users using the ORIGINAL password (not the hash)
        const { data: userData, error: userError } = await supabase.auth.admin.createUser({
            email: email.toLowerCase(),
            password: password,
            email_confirm: true,
            user_metadata: {
                full_name: pending.full_name
            }
        })

        if (userError) {
            console.error('User creation error:', userError)
            return new Response(
                JSON.stringify({ error: 'Failed to create account. Please try again.' }),
                { status: 500, headers: CORS_HEADERS }
            )
        }

        // Clean up pending registration
        await supabase.from('pending_registrations').delete().eq('email', email.toLowerCase())

        return new Response(
            JSON.stringify({
                success: true,
                message: 'Account created successfully',
                user: {
                    id: userData.user?.id,
                    email: userData.user?.email
                }
            }),
            { headers: CORS_HEADERS }
        )

    } catch (error) {
        console.error('Error:', error)
        return new Response(
            JSON.stringify({ error: 'Internal server error' }),
            { status: 500, headers: CORS_HEADERS }
        )
    }
})
