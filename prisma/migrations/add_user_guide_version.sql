ALTER TABLE intgr_2_1_user_guides
  ADD COLUMN user_guide_version INTEGER;

UPDATE intgr_2_1_user_guides
SET user_guide_version = 1
WHERE user_guide_version IS NULL;

ALTER TABLE intgr_2_1_user_guides
  ALTER COLUMN user_guide_version SET NOT NULL;

ALTER TABLE intgr_2_1_user_guides
  DROP CONSTRAINT xpkintrg_2_1;

ALTER TABLE intgr_2_1_user_guides
  ADD CONSTRAINT xpkintrg_2_1 PRIMARY KEY (version_id, user_guide_version);
