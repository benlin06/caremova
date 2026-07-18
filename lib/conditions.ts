// patient.primary_conditions stays a plain `text` column (see
// supabase/migrations/20260714000000_initial_schema.sql) — no migration
// needed for the move to discrete condition tags, since a JSON array of
// strings serializes fine into an existing text column. Older rows written
// before this feature existed hold a freeform paragraph instead of JSON;
// parseConditions() falls back to splitting those on commas/newlines so
// they still render as tags instead of one blob.

export function parseConditions(raw: string | null): string[] {
  const trimmed = raw?.trim();
  if (!trimmed) return [];

  try {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed) && parsed.every((v) => typeof v === 'string')) {
      return parsed.map((v) => v.trim()).filter(Boolean);
    }
  } catch {
    // Not JSON — legacy freeform value, handled below.
  }

  return trimmed
    .split(/[,\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function serializeConditions(tags: string[]): string | null {
  const cleaned = tags.map((t) => t.trim()).filter(Boolean);
  return cleaned.length > 0 ? JSON.stringify(cleaned) : null;
}
