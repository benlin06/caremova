-- Structured medication scheduling: migrate the old free-text schedule
-- description into real dose times.
--
-- Before this, medication.schedule carried an optional `text` field ("Twice
-- daily", "8am/8pm") that was purely descriptive — Today's Medications and
-- the reminder scheduler both only understood `frequency`/`days` (which day)
-- and, separately, an optional `times` array that was reminder-only and had
-- no bearing on whether a medication counted as "given" for the day. That
-- meant a medication dosed morning and night flipped to Given the moment
-- either dose was logged, and the free text describing *when* was never
-- machine-readable.
--
-- `times` is now the authoritative set of dose slots — see
-- lib/medication-schedule.ts's doseSlots()/effectiveSchedule(). This
-- migration gives every existing medication a best-effort value for it,
-- mirroring the JS parser in inferTimesFromText() so a medication reads the
-- same whether the client falls back to inferring on the fly (schedules
-- with no `times` key at all) or reads what this migration wrote:
--
--   * A `text` description matching a recognisable dosing pattern ("twice
--     daily", "TID", "at bedtime", ...) gets that many default times.
--   * Anything else (no text, or text that doesn't match) gets no times —
--     a single unspecified ("anytime") dose per due day, same as before —
--     and needsTimeReview: true, which the Edit Medication sheet reads to
--     nudge the person who owns this medication to set real ones.
--
-- Medications that already carry a non-empty `times` (set earlier as
-- reminder times) are left untouched: those times become their authoritative
-- schedule as-is, which is the correct outcome — a reminder that already
-- fires at 8am and 8pm was already describing this medication's real dose
-- times, just for a different purpose.
--
-- Safe to run more than once: the `not (schedule ? 'times')` guard means a
-- medication already carrying a `times` key (even an empty one, which only
-- this migration or a subsequent app save ever writes) is never touched
-- again.

update public.medication
set schedule = schedule
  || jsonb_build_object(
       'times',
       case
         when schedule ->> 'text' ~* '\y(twice|two times|2x|bid)\y'
           then '["08:00","20:00"]'::jsonb
         when schedule ->> 'text' ~* '\y(three times|thrice|3x|tid)\y'
           then '["08:00","14:00","20:00"]'::jsonb
         when schedule ->> 'text' ~* '\y(four times|4x|qid)\y'
           then '["08:00","12:00","16:00","20:00"]'::jsonb
         when schedule ->> 'text' ~* '\y(bedtime|at night|nightly)\y'
           then '["20:00"]'::jsonb
         when schedule ->> 'text' ~* '\ymorning\y'
           then '["08:00"]'::jsonb
         when schedule ->> 'text' ~* '\y(once|one time|1x|qd|daily)\y'
           then '["08:00"]'::jsonb
         else '[]'::jsonb
       end,
       'needsTimeReview',
       to_jsonb(
         not (
           schedule ->> 'text' ~* '\y(twice|two times|2x|bid|three times|thrice|3x|tid|four times|4x|qid|bedtime|at night|nightly|morning|once|one time|1x|qd|daily)\y'
         )
       )
     )
where schedule is not null
  and not (schedule ? 'times');
