-- Push notification token storage (Part A #1).
--
-- Expo delivers remote push through its own service given a per-device Expo
-- push token (see lib/notifications.ts). We store the most recently
-- registered token per user so a backend/send job could target them. A
-- single column (rather than a devices table) means the last device to
-- register wins — adequate here; multi-device fan-out is a documented
-- follow-up, not built.
--
-- No RLS changes are needed: user_update_self already lets a user write
-- their own row (auth_id = auth.uid()), which is exactly who registers a
-- token. push_token is deliberately left out of the client's USER_COLUMNS
-- select list (hooks/use-app-user.ts) so a teammate reading your row for
-- your name never pulls your device token.

alter table public."user"
  add column push_token text,
  add column push_token_updated_at timestamptz;
