PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_reports_schedules` (
	`id` text PRIMARY KEY,
	`definition_id` text,
	`report_key` text,
	`scope_id` text,
	`cadence` text NOT NULL,
	`on_day` integer,
	`send_at` text NOT NULL,
	`period_rule` text NOT NULL,
	`next_due_at` integer,
	`owner_id` text NOT NULL,
	`state` text DEFAULT 'active' NOT NULL,
	`paused_reason` text,
	`failures` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_reports_schedules_definition_id_reports_definitions_id_fk` FOREIGN KEY (`definition_id`) REFERENCES `reports_definitions`(`id`),
	CONSTRAINT "reports_schedules_one_report" CHECK(("definition_id" IS NULL) <> ("report_key" IS NULL)),
	CONSTRAINT "reports_schedules_cadence" CHECK("cadence" IN ('weekly', 'monthly', 'season-end', 'committee-year-end')),
	CONSTRAINT "reports_schedules_period" CHECK("period_rule" IN ('scope', 'last-week', 'last-month', 'committee-year', 'last-committee-year')),
	CONSTRAINT "reports_schedules_state_values" CHECK("state" IN ('active', 'paused', 'ended')),
	CONSTRAINT "reports_schedules_paused" CHECK("paused_reason" IS NULL OR "paused_reason" IN ('by-person', 'owner-lost-ability', 'failed-three-times', 'report-archived', 'no-recipients')),
	CONSTRAINT "reports_schedules_day" CHECK(("cadence" = 'weekly' AND "on_day" BETWEEN 1 AND 7) OR ("cadence" = 'monthly' AND "on_day" BETWEEN 1 AND 28) OR ("cadence" IN ('season-end', 'committee-year-end') AND "on_day" IS NULL)),
	CONSTRAINT "reports_schedules_send_at" CHECK("send_at" GLOB '[0-2][0-9]:[0-5][0-9]'),
	CONSTRAINT "reports_schedules_failures" CHECK("failures" >= 0)
);
--> statement-breakpoint
INSERT INTO `__new_reports_schedules`(`id`, `definition_id`, `report_key`, `scope_id`, `cadence`, `on_day`, `send_at`, `period_rule`, `next_due_at`, `owner_id`, `state`, `paused_reason`, `failures`, `created_at`, `updated_at`) SELECT `id`, `definition_id`, `report_key`, `scope_id`, `cadence`, `on_day`, `send_at`, `period_rule`, `next_due_at`, `owner_id`, `state`, `paused_reason`, `failures`, `created_at`, `updated_at` FROM `reports_schedules`;--> statement-breakpoint
CREATE TABLE `__hold_reports_schedule_recipients` AS SELECT `schedule_id`, `account_id`, `skipped_at` FROM `reports_schedule_recipients`;--> statement-breakpoint
DELETE FROM `reports_schedule_recipients`;--> statement-breakpoint
DROP TABLE `reports_schedules`;--> statement-breakpoint
ALTER TABLE `__new_reports_schedules` RENAME TO `reports_schedules`;--> statement-breakpoint
INSERT INTO `reports_schedule_recipients`(`schedule_id`, `account_id`, `skipped_at`) SELECT `schedule_id`, `account_id`, `skipped_at` FROM `__hold_reports_schedule_recipients`;--> statement-breakpoint
DROP TABLE `__hold_reports_schedule_recipients`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `reports_schedules_due` ON `reports_schedules` (`state`,`next_due_at`);--> statement-breakpoint
CREATE INDEX `reports_schedules_owner` ON `reports_schedules` (`owner_id`,`state`);