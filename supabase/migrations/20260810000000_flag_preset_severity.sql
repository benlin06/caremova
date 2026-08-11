-- Per-preset severity for patient_flag_preset.
--
-- 20260724040000_patient_flag_preset.sql deliberately left severity off the
-- preset, deriving it from the check-in status instead (Concerning -> med,
-- Urgent -> high). That falls apart the moment a preset is raised on its own:
-- the Check-In sheet doubles as a plain "raise a flag" entry point with no
-- status picked at all, and every such flag came out 'med' regardless of what
-- it was. "Fall risk" and "Refuses fluids" are not the same urgency, and
-- there was no way anywhere in the app to say so.
--
-- Severity now lives on the preset (the primary_caretaker sets it when
-- defining the preset) and is used verbatim when the preset raises a flag.
-- Defaulting to 'med' preserves what existing presets already produced.
--
-- No RLS changes needed: patient_flag_preset's policies are table-wide, not
-- column-scoped.
alter table public.patient_flag_preset
  add column severity public.issue_severity not null default 'med';
