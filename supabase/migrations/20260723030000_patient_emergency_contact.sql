-- Emergency contact and primary doctor fields, alongside the existing
-- primary_conditions column. Nullable/optional, editable by
-- primary_caretaker (patient_update_primary already covers every column on
-- this table) and readable by every care team role
-- (patient_select_members already covers every column too) — no RLS changes
-- needed.
alter table public.patient
  add column emergency_contact_name text,
  add column emergency_contact_phone text,
  add column primary_doctor_name text,
  add column primary_doctor_phone text;
