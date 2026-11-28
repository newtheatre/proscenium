CREATE TABLE `productions_report_notes` (
	`id` text PRIMARY KEY,
	`report_id` text NOT NULL,
	`kind` text NOT NULL,
	`replaces_id` text,
	`department_term_id` text,
	`body` text NOT NULL,
	`action` integer DEFAULT false NOT NULL,
	`author_id` text NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_productions_report_notes_report_id_productions_show_reports_id_fk` FOREIGN KEY (`report_id`) REFERENCES `productions_show_reports`(`id`),
	CONSTRAINT `fk_productions_report_notes_replaces_id_productions_report_notes_id_fk` FOREIGN KEY (`replaces_id`) REFERENCES `productions_report_notes`(`id`),
	CONSTRAINT `fk_productions_report_notes_department_term_id_core_terms_id_fk` FOREIGN KEY (`department_term_id`) REFERENCES `core_terms`(`id`),
	CONSTRAINT "productions_report_notes_kind" CHECK("kind" IN ('note', 'addendum', 'correction')),
	CONSTRAINT "productions_report_notes_replaces" CHECK(("kind" = 'correction') = ("replaces_id" IS NOT NULL)),
	CONSTRAINT "productions_report_notes_body" CHECK(length("body") BETWEEN 1 AND 2000)
);
--> statement-breakpoint
CREATE TABLE `productions_report_timings` (
	`id` text PRIMARY KEY,
	`report_id` text NOT NULL,
	`kind` text NOT NULL,
	`act` integer,
	`at` integer NOT NULL,
	`source` text NOT NULL,
	`front_of_house_timing_id` text,
	`recorded_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_productions_report_timings_report_id_productions_show_reports_id_fk` FOREIGN KEY (`report_id`) REFERENCES `productions_show_reports`(`id`),
	CONSTRAINT "productions_report_timings_kind" CHECK("kind" IN ('half', 'quarter', 'five', 'beginners', 'clearance', 'act-up', 'act-down', 'hold-start', 'hold-end', 'show-stop', 'show-resume')),
	CONSTRAINT "productions_report_timings_source" CHECK("source" IN ('typed', 'front-of-house', 'show-call')),
	CONSTRAINT "productions_report_timings_act" CHECK(("kind" IN ('act-up', 'act-down')) = ("act" IS NOT NULL) AND ("act" IS NULL OR "act" BETWEEN 1 AND 9))
);
--> statement-breakpoint
CREATE TABLE `productions_show_reports` (
	`id` text PRIMARY KEY,
	`performance_id` text NOT NULL,
	`production_id` text NOT NULL,
	`state` text DEFAULT 'draft' NOT NULL,
	`summary` text,
	`show_stopped` integer DEFAULT false NOT NULL,
	`started_by` text,
	`submitted_at` integer,
	`submitted_by` text,
	`snapshot` text,
	`distributed_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_productions_show_reports_performance_id_core_performances_id_fk` FOREIGN KEY (`performance_id`) REFERENCES `core_performances`(`id`),
	CONSTRAINT `fk_productions_show_reports_production_id_core_productions_id_fk` FOREIGN KEY (`production_id`) REFERENCES `core_productions`(`id`),
	CONSTRAINT "productions_show_reports_state" CHECK("state" IN ('draft', 'submitted')),
	CONSTRAINT "productions_show_reports_summary" CHECK("summary" IS NULL OR length("summary") <= 2000),
	CONSTRAINT "productions_show_reports_submitted" CHECK(("state" = 'submitted') = ("submitted_at" IS NOT NULL AND "snapshot" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE `productions_tasks` ADD `from_note_id` text REFERENCES productions_report_notes(id);--> statement-breakpoint
CREATE INDEX `productions_report_notes_report` ON `productions_report_notes` (`report_id`,`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `productions_report_timings_once` ON `productions_report_timings` (`report_id`,`kind`,`act`) WHERE "productions_report_timings"."kind" NOT IN ('hold-start', 'hold-end');--> statement-breakpoint
CREATE INDEX `productions_report_timings_report` ON `productions_report_timings` (`report_id`,`at`);--> statement-breakpoint
CREATE UNIQUE INDEX `productions_show_reports_performance` ON `productions_show_reports` (`performance_id`);--> statement-breakpoint
CREATE INDEX `productions_show_reports_production` ON `productions_show_reports` (`production_id`,`state`);
--> statement-breakpoint
DROP TRIGGER IF EXISTS `productions_report_notes_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `productions_report_notes_append_only_delete` BEFORE DELETE ON `productions_report_notes` BEGIN SELECT RAISE(ABORT, 'append-only: productions_report_notes'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `productions_report_notes_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `productions_report_notes_append_only_update` BEFORE UPDATE ON `productions_report_notes` WHEN NOT (NEW.`id` IS OLD.`id` AND NEW.`report_id` IS OLD.`report_id` AND NEW.`kind` IS OLD.`kind` AND NEW.`replaces_id` IS OLD.`replaces_id` AND NEW.`department_term_id` IS OLD.`department_term_id` AND NEW.`body` IS OLD.`body` AND NEW.`action` IS OLD.`action` AND NEW.`author_id` IS OLD.`author_id` AND NEW.`created_at` IS OLD.`created_at`) BEGIN SELECT RAISE(ABORT, 'append-only: productions_report_notes'); END;
