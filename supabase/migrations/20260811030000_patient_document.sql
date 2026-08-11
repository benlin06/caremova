-- Documents attached to a patient's profile: discharge summaries, med lists,
-- hospital printouts — the paper a family gets handed at 6pm and has lost by
-- the next shift. Storage and retrieval only: nothing here reads inside the
-- file, and no field is parsed out of it into structured data.
--
-- Two halves that have to agree with each other:
--
--   public.patient_document   metadata (display name, who, when, where)
--   storage bucket            the bytes, private, one folder per patient
--
-- The folder name IS the patient id, and every storage policy below reads
-- the caller's role out of that folder. That's what makes a bucket-wide
-- policy patient-scoped, so it has to hold for every object in the bucket —
-- see the storage_path check on the insert policy, which is what stops a
-- metadata row from pointing at another patient's folder.
--
-- Permissions (the same three-way split the app's UI mirrors):
--   read/download   any active member, any role — family included
--   upload          primary_caretaker + caretaker
--   delete          primary_caretaker only
--
-- Run this in the Supabase SQL Editor as the dashboard's default role: the
-- storage.objects policies below need an owner-level role, which the SQL
-- Editor has and a PostgREST client does not. If any of them comes back
-- "must be owner of table objects", run `set role supabase_storage_admin;`
-- first and re-run from that policy on.

-- ---------------------------------------------------------------------------
-- Metadata table
-- ---------------------------------------------------------------------------

create table public.patient_document (
  id           uuid primary key default gen_random_uuid(),
  patient_id   uuid not null references public.patient (id) on delete cascade,
  -- The filename as the uploader saw it. Kept separate from storage_path
  -- because the path is uniquified and slugified for object-key safety, and
  -- "Discharge Summary 4 Aug.pdf" is what the care team is looking for.
  name         text not null,
  -- Object key within the bucket, always '<patient_id>/<something>'. Unique
  -- so a retried upload can never quietly attach two rows to one object and
  -- have the first delete strand the second.
  storage_path text not null unique,
  mime_type    text,
  size_bytes   bigint,
  uploaded_by  uuid references public."user" (id) on delete set null,
  uploaded_at  timestamptz not null default now()
);

create index patient_document_patient_id_idx
  on public.patient_document (patient_id, uploaded_at desc);

alter table public.patient_document enable row level security;

create policy "patient_document_select_members" on public.patient_document
for select to authenticated
using (public.is_active_member(patient_id));

-- storage_path is pinned to the patient's own folder here, not just in the
-- storage policy. Without it a caretaker on patient A could file a row
-- claiming patient A while pointing storage_path at patient B's folder, and
-- the signed-URL request that follows would be authorized against B's
-- folder — which they are not on the team for. Belt and braces: the read
-- would fail anyway, but the row should never exist.
create policy "patient_document_insert_caretakers" on public.patient_document
for insert to authenticated
with check (
  public.my_role(patient_id) in ('primary_caretaker', 'caretaker')
  and storage_path like patient_id::text || '/%'
);

-- No update policy on purpose. Renaming a document is not a feature yet, and
-- an update that could move storage_path would sidestep the check above.

create policy "patient_document_delete_primary" on public.patient_document
for delete to authenticated
using (public.my_role(patient_id) = 'primary_caretaker');

-- ---------------------------------------------------------------------------
-- Storage bucket
-- ---------------------------------------------------------------------------

-- Private (public = false): every read goes through a signed URL, which is
-- only issued to a caller the select policy below lets through. A public
-- bucket would make a guessable URL enough to read someone's discharge
-- summary.
--
-- The size and MIME limits are enforced here as well as in the client
-- because the client is only a suggestion — anyone with the anon key can
-- call the storage API directly.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'patient-documents',
  'patient-documents',
  false,
  10485760, -- 10 MB
  array[
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'image/heic',
    'image/heif'
  ]
)
on conflict (id) do update
set public             = excluded.public,
    file_size_limit    = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- The patient id an object belongs to, from the first segment of its key.
--
-- A plain ((storage.foldername(name))[1])::uuid would do the same job until
-- the day a single object exists whose first segment isn't a uuid — a
-- service-role upload, a stray fixture — at which point the cast raises and
-- *every* member's listing of the bucket errors out, not just that object's.
-- Returning null instead degrades to "nobody can see that one".
create or replace function public.storage_patient_id(p_name text)
returns uuid
language plpgsql
immutable
set search_path = public
as $$
begin
  return split_part(p_name, '/', 1)::uuid;
exception
  when others then
    return null;
end;
$$;

revoke execute on function public.storage_patient_id(text) from public, anon;
grant execute on function public.storage_patient_id(text) to authenticated;

-- Read/download: any active member, any role. Family can't upload and can't
-- delete, but the whole point of putting the discharge summary here is that
-- the daughter who wasn't at the hospital can read it.
create policy "patient_document_object_select_members" on storage.objects
for select to authenticated
using (
  bucket_id = 'patient-documents'
  and public.is_active_member(public.storage_patient_id(name))
);

create policy "patient_document_object_insert_caretakers" on storage.objects
for insert to authenticated
with check (
  bucket_id = 'patient-documents'
  and public.my_role(public.storage_patient_id(name)) in ('primary_caretaker', 'caretaker')
);

-- No update policy, which also means no upsert: an upload to an existing key
-- fails rather than silently replacing a document somebody is relying on.
-- Client-side keys carry a uuid so they don't collide in the first place.

create policy "patient_document_object_delete_primary" on storage.objects
for delete to authenticated
using (
  bucket_id = 'patient-documents'
  and public.my_role(public.storage_patient_id(name)) = 'primary_caretaker'
);

-- Note: deleting a patient cascades the metadata rows away but leaves the
-- objects in the bucket — storage has no FK to cascade through. They're
-- unreachable at that point (no membership means no policy passes), so this
-- is a cleanup job, not an exposure.
