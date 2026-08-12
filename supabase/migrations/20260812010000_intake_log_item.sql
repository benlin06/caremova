-- What was actually eaten or drunk, as a field of its own.
--
-- Food/fluid rows already carry how much (amount = all/most/some/none) and
-- free-text notes (detail), but not what — so "Water" and "Soup" could only
-- ever be typed into the notes, where nothing can count them, group them or
-- put them in a column on a report. This adds the missing noun.
--
-- Deliberately a new column rather than another reuse of `amount` (the trick
-- 'sleep', 'status_check' and 'activity' all play): on a food/fluid row
-- `amount` is already spoken for by the portion, and the two are different
-- facts about the same entry — "Soup, most of it" needs both.
--
-- Free text, not an enum or a lookup table: what a household eats is not a
-- closed set, and the app offers quick-select chips built from this patient's
-- own history (the same approach activity names take) rather than a
-- curated list. Null on every existing row, and null stays legal — an
-- intake logged without naming the item is still a valid intake.
--
-- No RLS changes: intake_log's policies key off patient_id/logged_by/role,
-- never off the columns, so this is covered by the existing
-- intake_log_select_members / intake_log_insert_carers /
-- intake_log_update_carers / intake_log_delete_carers policies.

alter table public.intake_log
  add column if not exists item text;

-- Backs the quick-select chips, which scan this patient's recent food/fluid
-- rows newest-first for distinct items. The existing
-- intake_log_patient_type_timestamp_idx (patient_id, type, timestamp desc)
-- already orders that scan; this partial index keeps it off the rows that
-- can never contribute a suggestion.
create index if not exists intake_log_item_idx
  on public.intake_log (patient_id, timestamp desc)
  where item is not null;
