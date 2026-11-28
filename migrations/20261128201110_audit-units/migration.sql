CREATE TABLE `core_audit_units` (
	`id` text PRIMARY KEY,
	`at` integer NOT NULL,
	`actor_account_id` text,
	`actor_kind` text NOT NULL,
	`source_kind` text NOT NULL,
	`source` text,
	`module_id` text,
	`ability` text,
	`allowed_by` text,
	`writes` text NOT NULL,
	`origin_unit_id` text,
	`request_id` text
);
--> statement-breakpoint
ALTER TABLE `core_jobs` ADD `origin_unit_id` text;--> statement-breakpoint
CREATE INDEX `core_audit_unit` ON `core_audit` (`unit_id`);--> statement-breakpoint
CREATE INDEX `core_audit_units_at` ON `core_audit_units` (`at`);--> statement-breakpoint
CREATE INDEX `core_audit_units_actor` ON `core_audit_units` (`actor_account_id`,`at`);--> statement-breakpoint
CREATE INDEX `core_audit_units_origin` ON `core_audit_units` (`origin_unit_id`);
--> statement-breakpoint
DROP TRIGGER IF EXISTS `core_audit_units_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `core_audit_units_append_only_delete` BEFORE DELETE ON `core_audit_units` BEGIN SELECT RAISE(ABORT, 'append-only: core_audit_units'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `core_audit_units_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `core_audit_units_append_only_update` BEFORE UPDATE ON `core_audit_units` WHEN NOT (NEW.`id` IS OLD.`id` AND NEW.`at` IS OLD.`at` AND NEW.`actor_account_id` IS OLD.`actor_account_id` AND NEW.`actor_kind` IS OLD.`actor_kind` AND NEW.`source_kind` IS OLD.`source_kind` AND NEW.`source` IS OLD.`source` AND NEW.`module_id` IS OLD.`module_id` AND NEW.`ability` IS OLD.`ability` AND NEW.`allowed_by` IS OLD.`allowed_by` AND NEW.`writes` IS OLD.`writes` AND NEW.`origin_unit_id` IS OLD.`origin_unit_id` AND NEW.`request_id` IS OLD.`request_id`) BEGIN SELECT RAISE(ABORT, 'append-only: core_audit_units'); END;
