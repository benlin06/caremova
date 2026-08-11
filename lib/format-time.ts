// Coarse relative time for lower-stakes timestamps, e.g. "6h ago", "2d ago".
export function formatRelativeShort(iso: string, now: Date = new Date()): string {
  const diffMin = Math.floor((now.getTime() - new Date(iso).getTime()) / 60000);
  if (diffMin < 1) return 'just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

// Minute-precise relative time for the highest-stakes timestamp (last
// status), e.g. "2h 14m ago".
export function formatRelativePrecise(iso: string, now: Date = new Date()): string {
  const diffMin = Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / 60000));
  if (diffMin < 1) return 'just now';
  const hrs = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  if (hrs === 0) return `${mins}m ago`;
  if (mins === 0) return `${hrs}h ago`;
  return `${hrs}h ${mins}m ago`;
}

// Full timestamp for tap-to-reveal, e.g. "Jul 14, 2:15 PM".
export function formatAbsolute(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

// e.g. "Aug 4, 2026" — a timestamp rendered as a plain calendar date, for
// things that were filed rather than logged. A document's upload date is
// answering "how current is this?", where the minute it landed is noise and
// the year isn't (unlike formatAbsolute above, which is always about today).
export function formatDateStamp(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

// Live shift duration, e.g. "1h 24m" or "42m".
export function formatDuration(startIso: string, now: Date = new Date()): string {
  const diffMin = Math.max(0, Math.floor((now.getTime() - new Date(startIso).getTime()) / 60000));
  const hrs = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  if (hrs === 0) return `${mins}m`;
  return `${hrs}h ${mins}m`;
}

// e.g. "8:00 AM" — used when drafting the handoff summary from logged times.
export function formatClock(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

// e.g. "May 3, 1950" — dob is a bare date (no time component), so it's
// anchored to local midnight rather than parsed as UTC like the timestamps
// above, which would risk shifting the day in negative UTC-offset zones.
export function formatDob(dob: string): string {
  return new Date(`${dob}T00:00:00`).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

// Whole years since dob, anchored to local midnight for the same reason as
// formatDob above.
export function computeAge(dob: string, now: Date = new Date()): number {
  const birth = new Date(`${dob}T00:00:00`);
  let age = now.getFullYear() - birth.getFullYear();
  const monthDiff = now.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < birth.getDate())) {
    age--;
  }
  return age;
}
