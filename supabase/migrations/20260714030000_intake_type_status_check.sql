-- Adds a "quick status check-in" option alongside last-known-well marking:
-- a caretaker can optionally record a coarse status label (Good/Fair/
-- Concerning/Urgent) plus free-text notes, stored as its own intake_log
-- entry (amount = the label, detail = the notes).

alter type public.intake_type add value 'status_check';
