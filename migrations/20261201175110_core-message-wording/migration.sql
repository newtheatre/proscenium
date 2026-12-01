CREATE TABLE `core_notification_template_drafts` (
	`id` text PRIMARY KEY,
	`type_key` text NOT NULL,
	`locale` text NOT NULL,
	`subject` text NOT NULL,
	`body` text NOT NULL,
	`action` text,
	`updated_by` text,
	`updated_at` integer NOT NULL,
	CONSTRAINT "core_notification_template_drafts_subject" CHECK(length("subject") BETWEEN 1 AND 200),
	CONSTRAINT "core_notification_template_drafts_body" CHECK(length("body") BETWEEN 1 AND 10000),
	CONSTRAINT "core_notification_template_drafts_action" CHECK("action" IS NULL OR length("action") BETWEEN 1 AND 60)
);
--> statement-breakpoint
CREATE TABLE `core_notification_templates` (
	`id` text PRIMARY KEY,
	`type_key` text NOT NULL,
	`locale` text NOT NULL,
	`version` integer NOT NULL,
	`use_shipped` integer DEFAULT false NOT NULL,
	`subject` text,
	`body` text,
	`action` text,
	`published_by` text,
	`created_at` integer NOT NULL,
	CONSTRAINT "core_notification_templates_version_positive" CHECK("version" > 0),
	CONSTRAINT "core_notification_templates_words" CHECK("use_shipped" = 1 OR ("subject" IS NOT NULL AND "body" IS NOT NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `core_notification_template_drafts_type` ON `core_notification_template_drafts` (`type_key`,`locale`);--> statement-breakpoint
CREATE UNIQUE INDEX `core_notification_templates_version` ON `core_notification_templates` (`type_key`,`locale`,`version`);
--> statement-breakpoint
DROP TRIGGER IF EXISTS `core_notification_templates_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `core_notification_templates_append_only_delete` BEFORE DELETE ON `core_notification_templates` BEGIN SELECT RAISE(ABORT, 'append-only: core_notification_templates'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `core_notification_templates_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `core_notification_templates_append_only_update` BEFORE UPDATE ON `core_notification_templates` WHEN NOT (NEW.`id` IS OLD.`id` AND NEW.`type_key` IS OLD.`type_key` AND NEW.`locale` IS OLD.`locale` AND NEW.`version` IS OLD.`version` AND NEW.`use_shipped` IS OLD.`use_shipped` AND NEW.`subject` IS OLD.`subject` AND NEW.`body` IS OLD.`body` AND NEW.`action` IS OLD.`action` AND NEW.`published_by` IS OLD.`published_by` AND NEW.`created_at` IS OLD.`created_at`) BEGIN SELECT RAISE(ABORT, 'append-only: core_notification_templates'); END;
