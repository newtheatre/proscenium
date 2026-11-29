ALTER TABLE `core_audit` ADD `subject_account_id` text;--> statement-breakpoint
ALTER TABLE `core_audit` ADD `changes` text;--> statement-breakpoint
CREATE INDEX `core_audit_subject` ON `core_audit` (`subject_account_id`,`at`);
--> statement-breakpoint
DROP TRIGGER IF EXISTS `core_audit_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `core_audit_append_only_delete` BEFORE DELETE ON `core_audit` BEGIN SELECT RAISE(ABORT, 'append-only: core_audit'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `core_audit_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `core_audit_append_only_update` BEFORE UPDATE ON `core_audit` WHEN NOT (NEW.`id` IS OLD.`id` AND NEW.`at` IS OLD.`at` AND NEW.`actor_account_id` IS OLD.`actor_account_id` AND (NEW.`actor_name` IS OLD.`actor_name` OR NEW.`actor_name` IS 'Former member') AND NEW.`actor_kind` IS OLD.`actor_kind` AND NEW.`action` IS OLD.`action` AND NEW.`ability` IS OLD.`ability` AND NEW.`allowed_by` IS OLD.`allowed_by` AND NEW.`module_id` IS OLD.`module_id` AND NEW.`record_type` IS OLD.`record_type` AND NEW.`record_id` IS OLD.`record_id` AND NEW.`detail` IS OLD.`detail` AND NEW.`request_id` IS OLD.`request_id` AND NEW.`unit_id` IS OLD.`unit_id` AND NEW.`subject_account_id` IS OLD.`subject_account_id` AND NEW.`changes` IS OLD.`changes`) BEGIN SELECT RAISE(ABORT, 'append-only: core_audit'); END;
