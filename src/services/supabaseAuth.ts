import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface SessionUser {
    id: string;
    email: string;
    displayName: string;
}

interface SupabaseSessionLike {
    user?: {
        id: string;
        email?: string | null;
        user_metadata?: Record<string, unknown>;
    } | null;
}

function cleanEnvValue(raw: unknown): string {
    return String(raw || '')
        .trim()
        .replace(/^['"]|['"]$/g, '');
}

function normalizeSupabaseUrl(raw: unknown): string {
    const cleaned = cleanEnvValue(raw);
    if (!cleaned) return '';
    return cleaned
        .replace(/\/(rest|auth|storage|functions)\/v1.*$/i, '')
        .replace(/\/+$/, '');
}

const SUPABASE_URL = normalizeSupabaseUrl(import.meta.env.VITE_SUPABASE_URL);
const SUPABASE_KEY = cleanEnvValue(
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    import.meta.env.VITE_SUPABASE_ANON_KEY ||
    ''
);

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_KEY);

export function getSupabaseConfigError(): string | null {
    if (isSupabaseConfigured) return null;
    return 'VITE_SUPABASE_URL dan VITE_SUPABASE_PUBLISHABLE_KEY belum dikonfigurasi di file .env.local.';
}

let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient {
    if (!isSupabaseConfigured) {
        throw new Error(
            getSupabaseConfigError() ||
            'Konfigurasi Supabase belum tersedia di environment.'
        );
    }
    if (!cachedClient) {
        cachedClient = createClient(SUPABASE_URL, SUPABASE_KEY, {
            auth: {
                persistSession: true,
                autoRefreshToken: true,
                detectSessionInUrl: true,
            },
        });
    }
    return cachedClient;
}

function mapSupabaseSessionUser(
    session: SupabaseSessionLike | null
): SessionUser | null {
    const user = session?.user;
    if (!user?.email) return null;
    const meta = (user.user_metadata || {}) as Record<string, unknown>;
    const displayName = String(
        meta.full_name || meta.name || user.email.split('@')[0] || user.email
    ).trim();

    return {
        id: user.id,
        email: user.email.toLowerCase().trim(),
        displayName,
    };
}

export function initAuth(
    onAuthSuccess?: (user: SessionUser) => void,
    onAuthFailure?: () => void
): () => void {
    if (!isSupabaseConfigured) {
        onAuthFailure?.();
        return () => { };
    }

    const supabase = getSupabaseClient();
    let lastNotifiedKey = '';

    const handleSession = (session: SupabaseSessionLike | null) => {
        const mapped = mapSupabaseSessionUser(session);
        if (mapped) {
            const nextKey = `${mapped.id}:${mapped.email}`;
            if (nextKey !== lastNotifiedKey) {
                lastNotifiedKey = nextKey;
                onAuthSuccess?.(mapped);
            }
        } else if (lastNotifiedKey !== '__signed_out__') {
            lastNotifiedKey = '__signed_out__';
            onAuthFailure?.();
        }
    };

    void supabase.auth.getSession().then(({ data }) => {
        handleSession(data.session);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
        (_event, session) => {
            handleSession(session);
        }
    );

    return () => {
        listener.subscription.unsubscribe();
    };
}

export async function googleSignIn(): Promise<void> {
    const supabase = getSupabaseClient();
    const redirectTo =
        typeof window !== 'undefined' ? window.location.origin : undefined;

    const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
            redirectTo,
            queryParams: {
                prompt: 'select_account',
            },
        },
    });

    if (error) {
        throw new Error(
            error.message || 'Gagal memulai login Google melalui Supabase Auth.'
        );
    }
}

export async function getVerifiedAccessToken(
    forceRefresh = false
): Promise<string> {
    const supabase = getSupabaseClient();
    if (forceRefresh) {
        const { data, error } = await supabase.auth.refreshSession();
        if (error || !data.session?.access_token) {
            throw new Error('Sesi Google tidak ditemukan. Silakan masuk kembali.');
        }
        return data.session.access_token;
    }

    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session?.access_token) {
        throw new Error('Sesi Google tidak ditemukan. Silakan masuk kembali.');
    }
    return data.session.access_token;
}

export async function logout(): Promise<void> {
    if (!isSupabaseConfigured) return;
    const supabase = getSupabaseClient();
    await supabase.auth.signOut();
}

export function formatFriendlyAppError(err: unknown, fallback: string): string {
    const raw = err instanceof Error ? err.message : String(err || '');
    if (!raw) return fallback;
    const lower = raw.toLowerCase();
    if (
        lower.includes('row-level security') ||
        lower.includes('permission denied') ||
        lower.includes('42501')
    ) {
        return 'Akses ke database Supabase ditolak atau akun Anda belum terdaftar/aktif. Hubungi Admin.';
    }
    if (lower.includes('jwt') || lower.includes('token')) {
        return 'Sesi login Anda telah berakhir. Silakan keluar lalu masuk kembali dengan Google.';
    }
    return raw;
}
