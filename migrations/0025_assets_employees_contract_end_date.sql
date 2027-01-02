-- Add Contract End Date column to shared HR Directory (assets_employees)
-- Used by HR Affairs Vacation Form auto-fill (only populated when not expired as of today)

ALTER TABLE assets_employees ADD COLUMN contract_end_date TEXT NOT NULL DEFAULT '';
