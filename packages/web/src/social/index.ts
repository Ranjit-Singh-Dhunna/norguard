import { createLocalSocialProvider } from './localFallbackService';
import { createSupabaseSocialProvider } from './supabaseService';
import type { SocialProvider } from './types';

export * from './types';

let cachedProvider: SocialProvider | null = null;

/**
 * Automatically uses production Supabase (Auth + Postgres + RLS) when configured,
 * otherwise falls back cleanly to localStorage + BroadcastChannel for instant local testing.
 */
export function getSocialProvider(): SocialProvider {
  if (cachedProvider) return cachedProvider;
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

  if (supabaseUrl && supabaseAnonKey) {
    cachedProvider = createSupabaseSocialProvider(supabaseUrl, supabaseAnonKey);
  } else {
    cachedProvider = createLocalSocialProvider();
  }
  return cachedProvider;
}
