CREATE TABLE `reports_schedule_recipients` (
	`schedule_id` text NOT NULL,
	`account_id` text NOT NULL,
	`skipped_at` integer,
	CONSTRAINT `fk_reports_schedule_recipients_schedule_id_reports_schedules_id_fk` FOREIGN KEY (`schedule_id`) REFERENCES `reports_schedules`(`id`)
);
--> statement-breakpoint
CREATE TABLE `reports_schedules` (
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
	CONSTRAINT "reports_schedules_paused" CHECK("paused_reason" IS NULL OR "paused_reason" IN ('by-person', 'owner-lost-ability', 'failed-three-times', 'report-archived')),
	CONSTRAINT "reports_schedules_day" CHECK(("cadence" = 'weekly' AND "on_day" BETWEEN 1 AND 7) OR ("cadence" = 'monthly' AND "on_day" BETWEEN 1 AND 28) OR ("cadence" IN ('season-end', 'committee-year-end') AND "on_day" IS NULL)),
	CONSTRAINT "reports_schedules_send_at" CHECK("send_at" GLOB '[0-2][0-9]:[0-5][0-9]'),
	CONSTRAINT "reports_schedules_failures" CHECK("failures" >= 0)
);
--> statement-breakpoint
ALTER TABLE `reports_runs` ADD `schedule_id` text REFERENCES reports_schedules(id);--> statement-breakpoint
CREATE INDEX `reports_schedule_recipients_schedule` ON `reports_schedule_recipients` (`schedule_id`,`account_id`);--> statement-breakpoint
CREATE INDEX `reports_schedule_recipients_account` ON `reports_schedule_recipients` (`account_id`);--> statement-breakpoint
CREATE INDEX `reports_schedules_due` ON `reports_schedules` (`state`,`next_due_at`);--> statement-breakpoint
CREATE INDEX `reports_schedules_owner` ON `reports_schedules` (`owner_id`,`state`);