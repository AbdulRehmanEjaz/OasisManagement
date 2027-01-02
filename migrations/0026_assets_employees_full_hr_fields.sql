-- Store complete HR employee roster metadata for current and future dashboard modules
-- Preserves Nationality, Project No., Staff Group, Serial No., Contract Status, and arbitrary extra columns

ALTER TABLE assets_employees ADD COLUMN nationality TEXT NOT NULL DEFAULT '';
ALTER TABLE assets_employees ADD COLUMN project_no TEXT NOT NULL DEFAULT '';
ALTER TABLE assets_employees ADD COLUMN staff_group TEXT NOT NULL DEFAULT '';
ALTER TABLE assets_employees ADD COLUMN serial_no TEXT NOT NULL DEFAULT '';
ALTER TABLE assets_employees ADD COLUMN contract_status TEXT NOT NULL DEFAULT '';
ALTER TABLE assets_employees ADD COLUMN extra_data TEXT NOT NULL DEFAULT '{}';
