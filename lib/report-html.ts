import {
  formatReportClock,
  formatSessionLength,
  reportIsEmpty,
  reportTotals,
  INTAKE_AMOUNT_LABEL,
  MEDICATION_STATUS_LABEL,
  type CareReport,
} from '@/lib/care-report';
import { computeAge, formatDob } from '@/lib/format-time';
import { SEVERITY_LABEL } from '@/lib/severity';

// The report as a standalone HTML document: what expo-print turns into a PDF
// on a phone, and what the browser prints or downloads on the web. It has to
// stand on its own on someone else's device with no network — so no external
// stylesheet, no webfont, no image. Print-first choices throughout: black on
// white, one column, tables that break across pages by row.

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function row(cells: (string | null)[]): string {
  return `<tr>${cells.map((cell) => `<td>${cell ? escapeHtml(cell) : '—'}</td>`).join('')}</tr>`;
}

function table(headings: string[], rows: string[]): string {
  if (rows.length === 0) return '';
  return `<table><thead><tr>${headings
    .map((heading) => `<th>${escapeHtml(heading)}</th>`)
    .join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
}

function section(title: string, body: string): string {
  if (!body) return '';
  return `<section><h2>${escapeHtml(title)}</h2>${body}</section>`;
}

// The patient line under the name: "76, F · Born May 3, 1950".
function patientMeta(report: CareReport): string {
  const bits: string[] = [];
  if (report.patient.dob) bits.push(String(computeAge(report.patient.dob)));
  if (report.patient.sex) bits.push(report.patient.sex);
  const identity = bits.join(', ');
  const born = report.patient.dob ? `Born ${formatDob(report.patient.dob)}` : null;
  return [identity || null, born].filter(Boolean).join(' · ');
}

function fileNameStem(report: CareReport): string {
  // Local date parts, not toISOString(): an 11:59 PM shift is already
  // tomorrow in UTC, and a file dated a day after the report it contains is
  // exactly the kind of thing that gets the wrong PDF taken to an
  // appointment.
  const start = new Date(report.startIso);
  const date = [
    start.getFullYear(),
    String(start.getMonth() + 1).padStart(2, '0'),
    String(start.getDate()).padStart(2, '0'),
  ].join('-');
  const who = report.patient.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return `${who || 'patient'}-${report.kind}-report-${date}`;
}

// The name the shared/downloaded file lands under. Kept next to the HTML it
// describes so the two can't drift.
export function reportFileName(report: CareReport, extension: 'pdf' | 'html'): string {
  return `${fileNameStem(report)}.${extension}`;
}

export function reportDocumentTitle(report: CareReport): string {
  return `${report.patient.name} — ${report.title}`;
}

export function renderReportHtml(report: CareReport): string {
  const totals = reportTotals(report);

  const summaryTiles = [
    { label: 'Meds given', value: String(totals.given) },
    { label: 'Not given', value: String(totals.missed) },
    { label: 'Food & fluid', value: String(totals.intake) },
    { label: 'Sleep', value: totals.sleepLabel },
    { label: 'Activities', value: String(totals.activities) },
    { label: 'Flags', value: String(totals.flags) },
  ]
    .map(
      (tile) =>
        `<div class="tile"><span class="tile-value">${escapeHtml(
          tile.value
        )}</span><span class="tile-label">${escapeHtml(tile.label)}</span></div>`
    )
    .join('');

  const facts = [
    report.patient.conditions.length > 0
      ? { label: 'Conditions', value: report.patient.conditions.join(', ') }
      : null,
    report.patient.emergencyContact
      ? { label: 'Emergency contact', value: report.patient.emergencyContact }
      : null,
    report.patient.doctor ? { label: 'Primary doctor', value: report.patient.doctor } : null,
    report.coverage.length > 0
      ? {
          label: report.coverage.length === 1 ? 'Covered by' : 'Covered by',
          value: report.coverage
            .map(
              (shift) =>
                `${shift.caretaker} (${formatReportClock(shift.startedAt)}–${
                  shift.endedAt ? formatReportClock(shift.endedAt) : 'ongoing'
                })`
            )
            .join(', '),
        }
      : null,
  ]
    .filter((fact): fact is { label: string; value: string } => fact !== null)
    .map(
      (fact) =>
        `<div class="fact"><span class="fact-label">${escapeHtml(
          fact.label
        )}</span><span class="fact-value">${escapeHtml(fact.value)}</span></div>`
    )
    .join('');

  // Flags lead: if anything on this page needs a doctor's attention, it is
  // here, and a report read in a waiting room may not get past page one.
  const flagsSection = section(
    'Flags raised',
    table(
      ['Time', 'Severity', 'Detail', 'Status', 'Raised by'],
      report.flags.map((flag) =>
        row([
          formatReportClock(flag.at),
          SEVERITY_LABEL[flag.severity],
          flag.description,
          flag.status === 'resolved' ? 'Resolved' : 'Open',
          flag.actor,
        ])
      )
    )
  );

  const medicationsSection = section(
    'Medications',
    table(
      ['Time', 'Medication', 'Dose', 'Outcome', 'Notes', 'Given by'],
      report.medications.map((med) =>
        row([
          formatReportClock(med.at),
          med.name,
          med.dosage,
          MEDICATION_STATUS_LABEL[med.status],
          med.notes,
          med.actor,
        ])
      )
    )
  );

  const intakeSection = section(
    'Food & fluid',
    table(
      ['Time', 'Type', 'Item', 'Amount', 'Notes', 'Logged by'],
      report.intake.map((entry) =>
        row([
          formatReportClock(entry.at),
          entry.type === 'food' ? 'Food' : 'Fluid',
          entry.item,
          entry.amount ? (INTAKE_AMOUNT_LABEL[entry.amount] ?? entry.amount) : null,
          entry.notes,
          entry.actor,
        ])
      )
    )
  );

  const sleepSection = section(
    'Sleep',
    table(
      ['Start', 'End', 'Length', 'Notes', 'Logged by'],
      report.sleep.map((session) =>
        row([
          formatReportClock(session.startedAt),
          session.endedAt ? formatReportClock(session.endedAt) : 'ongoing',
          formatSessionLength(session),
          session.notes,
          session.actor,
        ])
      )
    )
  );

  const activitiesSection = section(
    'Activities',
    table(
      ['Start', 'Activity', 'Length', 'Notes', 'Logged by'],
      report.activities.map((session) =>
        row([
          formatReportClock(session.startedAt),
          session.name,
          formatSessionLength(session),
          session.notes,
          session.actor,
        ])
      )
    )
  );

  const checkInsSection = section(
    'Check-ins',
    table(
      ['Time', 'Status', 'Notes', 'Checked by'],
      report.checkIns.map((checkIn) =>
        row([formatReportClock(checkIn.at), checkIn.status, checkIn.notes, checkIn.actor])
      )
    )
  );

  const lastSeenWellSection = section(
    'Last seen well',
    table(
      ['Time', 'Marked by'],
      report.lastSeenWell.map((entry) => row([formatReportClock(entry.at), entry.actor]))
    )
  );

  // Verbatim, in a block that keeps its line breaks: the handoff note is the
  // one piece of prose in the whole report, and it is the piece a doctor
  // reads first.
  const handoffSection = section(
    'Handoff notes',
    report.handoffNotes
      .map(
        (note) =>
          `<div class="note"><div class="note-meta">${escapeHtml(
            `${formatReportClock(note.at)} · ${note.author}`
          )}</div><div class="note-body">${escapeHtml(note.summary)}</div></div>`
      )
      .join('')
  );

  const body = reportIsEmpty(report)
    ? `<p class="empty">Nothing was logged during this ${
        report.kind === 'shift' ? 'shift' : 'day'
      }.</p>`
    : [
        flagsSection,
        medicationsSection,
        intakeSection,
        sleepSection,
        activitiesSection,
        checkInsSection,
        lastSeenWellSection,
        handoffSection,
      ].join('');

  const generated = new Date(report.generatedAt).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(reportDocumentTitle(report))}</title>
<style>
  @page { margin: 18mm 14mm; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 24px;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
    font-size: 12px;
    line-height: 1.5;
    color: #14181a;
    background: #fff;
  }
  .sheet { max-width: 760px; margin: 0 auto; }
  header { border-bottom: 2px solid #2f6f5e; padding-bottom: 12px; }
  .eyebrow {
    margin: 0 0 2px;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #2f6f5e;
  }
  h1 { margin: 0; font-size: 22px; line-height: 1.2; }
  .meta { margin: 2px 0 0; color: #5c6468; }
  .period { margin: 6px 0 0; font-size: 13px; font-weight: 600; }
  .facts { margin: 14px 0 0; display: grid; grid-template-columns: 1fr; gap: 4px; }
  .fact { display: flex; gap: 8px; align-items: baseline; }
  .fact-label { min-width: 130px; color: #5c6468; }
  .fact-value { font-weight: 600; }
  .summary {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 18px 0 4px;
  }
  .tile {
    flex: 1 1 96px;
    border: 1px solid #dfe3e5;
    border-radius: 8px;
    padding: 8px 10px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .tile-value { font-size: 17px; font-weight: 700; }
  .tile-label { font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; color: #5c6468; }
  section { margin-top: 20px; break-inside: auto; }
  h2 {
    margin: 0 0 6px;
    font-size: 13px;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: #2f6f5e;
    border-bottom: 1px solid #dfe3e5;
    padding-bottom: 4px;
  }
  table { width: 100%; border-collapse: collapse; }
  thead { display: table-header-group; }
  tr { break-inside: avoid; }
  th {
    text-align: left;
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: #5c6468;
    padding: 4px 6px 4px 0;
    border-bottom: 1px solid #eceff0;
  }
  td { padding: 5px 6px 5px 0; border-bottom: 1px solid #f2f4f5; vertical-align: top; }
  td:first-child { white-space: nowrap; width: 72px; }
  .note { border-left: 3px solid #dfe3e5; padding: 2px 0 2px 10px; margin-bottom: 10px; }
  .note-meta { font-size: 11px; color: #5c6468; }
  .note-body { white-space: pre-wrap; }
  .empty { margin: 24px 0; color: #5c6468; }
  footer {
    margin-top: 28px;
    padding-top: 10px;
    border-top: 1px solid #dfe3e5;
    font-size: 10px;
    color: #5c6468;
  }
</style>
</head>
<body>
  <div class="sheet">
    <header>
      <p class="eyebrow">${escapeHtml(report.title)}</p>
      <h1>${escapeHtml(report.patient.name)}</h1>
      <p class="meta">${escapeHtml(patientMeta(report))}</p>
      <p class="period">${escapeHtml(report.periodLabel)}</p>
      <div class="facts">${facts}</div>
    </header>
    <div class="summary">${summaryTiles}</div>
    ${body}
    <footer>
      Generated by ${escapeHtml(report.generatedBy)} on ${escapeHtml(generated)} · Caremova.
      Times are shown in the time zone of the device that produced this report.
    </footer>
  </div>
</body>
</html>`;
}
