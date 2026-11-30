DROP TRIGGER IF EXISTS `communications_consent_records_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `communications_consent_records_append_only_delete` BEFORE DELETE ON `communications_consent_records` WHEN NOT (OLD.`created_at` < unixepoch() * 1000 - 31536000000) BEGIN SELECT RAISE(ABORT, 'append-only: communications_consent_records'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `communications_consent_records_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `communications_consent_records_append_only_update` BEFORE UPDATE ON `communications_consent_records` WHEN NOT (NEW.`id` IS OLD.`id` AND NEW.`list_id` IS OLD.`list_id` AND NEW.`account_id` IS OLD.`account_id` AND (NEW.`email` IS OLD.`email` OR NEW.`email` IS NULL) AND NEW.`side` IS OLD.`side` AND NEW.`action` IS OLD.`action` AND NEW.`source` IS OLD.`source` AND NEW.`wording_id` IS OLD.`wording_id` AND NEW.`origin_type` IS OLD.`origin_type` AND NEW.`origin_id` IS OLD.`origin_id` AND NEW.`actor_id` IS OLD.`actor_id` AND (NEW.`statement` IS OLD.`statement` OR NEW.`statement` IS '[removed]') AND NEW.`created_at` IS OLD.`created_at`) BEGIN SELECT RAISE(ABORT, 'append-only: communications_consent_records'); END;
