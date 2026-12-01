ALTER TABLE fleet_vehicles ADD COLUMN gear TEXT NOT NULL DEFAULT '';
ALTER TABLE fleet_vehicles ADD COLUMN drive_option TEXT NOT NULL DEFAULT '';
ALTER TABLE fleet_vehicles ADD COLUMN status TEXT NOT NULL DEFAULT 'Active' CHECK(status IN ('Active','Non-Active'));

UPDATE fleet_vehicles
SET status = CASE
  WHEN trim(driver_name) = '' OR trim(driver_name) = '-' THEN 'Non-Active'
  ELSE 'Active'
END;
