-- Custom quick-access flag presets per patient (Part B #6).
--
-- A primary_caretaker defines a small set of patient-specific preset
-- buttons ("Fall risk", "Refuses medication", "Wandering") that appear as
-- quick-tap options in the Check-In / Raise-a-Flag flow (see
-- components/shift/check-in-sheet.tsx), pre-filling the flag description.
-- They augment — never replace — the free-text description field.
--
-- `label` is the button text; `description` is what gets pre-filled (falls
-- back to the label on the client when null, so a one-word preset needs no
-- separate description). Severity is intentionally NOT stored here: in the
-- check-in flow the flag's severity is derived from the check-in status
-- (Concerning -> med, Urgent -> high), so a preset only carries text.

create table public.patient_flag_preset (
  id          uuid primary key default gen_random_uuid(),
  patient_id  uuid not null references public.patient (id) on delete cascade,
  label       text not null,
  description text,
  sort_order  integer not null default 0,
  created_by  uuid references public."user" (id) on delete set null,
  created_at  timestamptz not null default now()
);

create index patient_flag_preset_patient_id_idx
  on public.patient_flag_preset (patient_id);

alter table public.patient_flag_preset enable row level security;

-- Read: any active member (they all use the presets when raising a flag).
-- Write: primary_caretaker only — consistent with medication/patient config,
-- which is also primary-only.

create policy "patient_flag_preset_select_members" on public.patient_flag_preset
for select to authenticated
using (public.is_active_member(patient_id));

create policy "patient_flag_preset_insert_primary" on public.patient_flag_preset
for insert to authenticated
with check (public.my_role(patient_id) = 'primary_caretaker');

create policy "patient_flag_preset_update_primary" on public.patient_flag_preset
for update to authenticated
using (public.my_role(patient_id) = 'primary_caretaker')
with check (public.my_role(patient_id) = 'primary_caretaker');

create policy "patient_flag_preset_delete_primary" on public.patient_flag_preset
for delete to authenticated
using (public.my_role(patient_id) = 'primary_caretaker');
