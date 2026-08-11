# Caremova

Caremova is a shift-handoff app for home care teams: caretakers start and end
shifts on a patient, log medications, intake, sleep and activities as they go,
raise flags when something needs attention, and leave a handoff note for
whoever is on next. Family members get read access to the same record.

Built with [Expo](https://expo.dev) (Expo Router, React Native, web) on top of
[Supabase](https://supabase.com) for auth, Postgres and row-level security.

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Provide the Supabase credentials in `.env` (see `lib/supabase.ts` for the
   variable names).

3. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo
- the browser, via `npx expo start --web`

## App identity

| | |
| --- | --- |
| Display name | Caremova |
| Expo slug | `caremova` |
| Deep-link scheme | `caremova://` |
| iOS bundle identifier | `com.caremova.app` |
| Android package | `com.caremova.app` |

The deep-link scheme is what Supabase sends auth emails back to on native
(`caremova://reset-password`, `caremova://confirm-email` — see
`lib/auth-redirect-urls.ts`), so both entries have to be on the Supabase
dashboard's **Authentication → URL Configuration → Redirect URLs** allow-list.

## Layout

- `app/` — routes (expo-router file-based routing); `app/(tabs)/` is the
  signed-in shell.
- `components/` — screen bodies and UI, grouped by feature (`shift/`,
  `patient/`, `calendar/`, `messages/`, `profile/`, `ui/`).
- `hooks/` — data hooks, one per table/concern, each wrapping Supabase calls.
- `lib/` — cross-cutting concerns: Supabase client, auth/patient context,
  formatting helpers.
- `supabase/migrations/` — the schema and every RLS policy, in order. This is
  the source of truth for who can do what; the client only mirrors it.

## Learn more

- [Expo documentation](https://docs.expo.dev/)
- [Expo Router](https://docs.expo.dev/router/introduction)
- [Supabase row level security](https://supabase.com/docs/guides/database/postgres/row-level-security)
