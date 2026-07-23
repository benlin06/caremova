import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_KEY!;

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    'Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_KEY. Add them to .env and restart the dev server.'
  );
}

// web.output: "static" prerenders routes in Node during `expo start --web`,
// where there's no `window` — AsyncStorage.getItem crashes hard reading it.
// Only wire up browser-only persistence once an actual window exists.
const isServer = typeof window === 'undefined';

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    storage: isServer ? undefined : AsyncStorage,
    autoRefreshToken: !isServer,
    persistSession: !isServer,
    // Needed so the password-recovery email link (which lands on
    // /reset-password with #access_token=...&type=recovery in the URL) gets
    // turned into a session automatically. Only does anything on web (reads
    // window.location internally); native recovery links are handled by
    // app/reset-password.tsx's own Linking listener instead.
    detectSessionInUrl: !isServer,
  },
});

// Supabase recommends only refreshing tokens while the app is foregrounded.
if (!isServer) {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      supabase.auth.startAutoRefresh();
    } else {
      supabase.auth.stopAutoRefresh();
    }
  });
}
