CREATE TABLE `rehearsals_call_people` (
	`id` text PRIMARY KEY,
	`call_id` text NOT NULL,
	`account_id` text NOT NULL,
	`source` text NOT NULL,
	`from_at` integer,
	`until_at` integer,
	`response` text DEFAULT 'none' NOT NULL,
	`response_note` text,
	`responded_at` integer,
	`attendance` text,
	`attendance_note` text,
	`told_version` integer DEFAULT -1 NOT NULL,
	`clash` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_rehearsals_call_people_call_id_rehearsals_calls_id_fk` FOREIGN KEY (`call_id`) REFERENCES `rehearsals_calls`(`id`),
	CONSTRAINT "rehearsals_call_people_source" CHECK("source" IN ('unit', 'added')),
	CONSTRAINT "rehearsals_call_people_times" CHECK("until_at" IS NULL OR "from_at" IS NULL OR "until_at" > "from_at"),
	CONSTRAINT "rehearsals_call_people_response" CHECK("response" IN ('none', 'seen', 'cannot')),
	CONSTRAINT "rehearsals_call_people_attendance" CHECK("attendance" IS NULL OR "attendance" IN ('present', 'late', 'absent', 'excused')),
	CONSTRAINT "rehearsals_call_people_response_note" CHECK("response_note" IS NULL OR length("response_note") <= 300),
	CONSTRAINT "rehearsals_call_people_attendance_note" CHECK("attendance_note" IS NULL OR length("attendance_note") <= 200)
);
--> statement-breakpoint
CREATE TABLE `rehearsals_call_units` (
	`call_id` text NOT NULL,
	`unit_id` text NOT NULL,
	`sort` integer NOT NULL,
	`at_local` text,
	`created_at` integer NOT NULL,
	CONSTRAINT `rehearsals_call_units_pk` PRIMARY KEY(`call_id`, `unit_id`),
	CONSTRAINT `fk_rehearsals_call_units_call_id_rehearsals_calls_id_fk` FOREIGN KEY (`call_id`) REFERENCES `rehearsals_calls`(`id`),
	CONSTRAINT `fk_rehearsals_call_units_unit_id_rehearsals_units_id_fk` FOREIGN KEY (`unit_id`) REFERENCES `rehearsals_units`(`id`),
	CONSTRAINT "rehearsals_call_units_at" CHECK("at_local" IS NULL OR "at_local" GLOB '[0-2][0-9]:[0-5][0-9]')
);
--> statement-breakpoint
CREATE TABLE `rehearsals_calls` (
	`id` text PRIMARY KEY,
	`schedule_id` text NOT NULL,
	`production_id` text NOT NULL,
	`kind_term_id` text NOT NULL,
	`title` text,
	`starts_at` integer NOT NULL,
	`ends_at` integer NOT NULL,
	`bookable_id` text,
	`place` text,
	`room_state` text DEFAULT 'none' NOT NULL,
	`room_lost_reason` text,
	`state` text NOT NULL,
	`version` integer DEFAULT 0 NOT NULL,
	`sheet_id` text,
	`notes` text,
	`private_notes` text,
	`attendance_taken` integer DEFAULT false NOT NULL,
	`cancel_note` text,
	`published_at` integer,
	`cancelled_at` integer,
	`created_by` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_rehearsals_calls_schedule_id_rehearsals_schedules_id_fk` FOREIGN KEY (`schedule_id`) REFERENCES `rehearsals_schedules`(`id`),
	CONSTRAINT `fk_rehearsals_calls_production_id_core_productions_id_fk` FOREIGN KEY (`production_id`) REFERENCES `core_productions`(`id`),
	CONSTRAINT `fk_rehearsals_calls_kind_term_id_core_terms_id_fk` FOREIGN KEY (`kind_term_id`) REFERENCES `core_terms`(`id`),
	CONSTRAINT `fk_rehearsals_calls_bookable_id_spaces_bookables_id_fk` FOREIGN KEY (`bookable_id`) REFERENCES `spaces_bookables`(`id`),
	CONSTRAINT `fk_rehearsals_calls_sheet_id_rehearsals_sheets_id_fk` FOREIGN KEY (`sheet_id`) REFERENCES `rehearsals_sheets`(`id`),
	CONSTRAINT "rehearsals_calls_times" CHECK("ends_at" > "starts_at" AND "ends_at" - "starts_at" <= 57600000),
	CONSTRAINT "rehearsals_calls_where" CHECK(("bookable_id" IS NULL) != ("place" IS NULL)),
	CONSTRAINT "rehearsals_calls_room" CHECK("room_state" IN ('none', 'requested', 'confirmed', 'lost') AND ("bookable_id" IS NOT NULL OR "room_state" = 'none')),
	CONSTRAINT "rehearsals_calls_lost" CHECK(("room_state" = 'lost') = ("room_lost_reason" IS NOT NULL) AND ("room_lost_reason" IS NULL OR "room_lost_reason" IN ('declined', 'expired', 'bumped', 'cancelled'))),
	CONSTRAINT "rehearsals_calls_state" CHECK("state" IN ('draft', 'published', 'cancelled', 'done')),
	CONSTRAINT "rehearsals_calls_title" CHECK("title" IS NULL OR length("title") <= 120),
	CONSTRAINT "rehearsals_calls_place" CHECK("place" IS NULL OR length("place") <= 200),
	CONSTRAINT "rehearsals_calls_notes" CHECK("notes" IS NULL OR length("notes") <= 2000),
	CONSTRAINT "rehearsals_calls_private_notes" CHECK("private_notes" IS NULL OR length("private_notes") <= 2000),
	CONSTRAINT "rehearsals_calls_cancel_note" CHECK("cancel_note" IS NULL OR length("cancel_note") <= 300)
);
--> statement-breakpoint
CREATE TABLE `rehearsals_kind_purposes` (
	`term_id` text PRIMARY KEY NOT NULL,
	`purpose_slug` text NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_rehearsals_kind_purposes_term_id_core_terms_id_fk` FOREIGN KEY (`term_id`) REFERENCES `core_terms`(`id`)
);
--> statement-breakpoint
CREATE TABLE `rehearsals_report_notes` (
	`id` text PRIMARY KEY,
	`report_id` text NOT NULL,
	`department_term_id` text NOT NULL,
	`body` text NOT NULL,
	`is_action` integer DEFAULT false NOT NULL,
	`done_at` integer,
	`done_by` text,
	`added_after_send` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_rehearsals_report_notes_report_id_rehearsals_reports_id_fk` FOREIGN KEY (`report_id`) REFERENCES `rehearsals_reports`(`id`),
	CONSTRAINT `fk_rehearsals_report_notes_department_term_id_core_terms_id_fk` FOREIGN KEY (`department_term_id`) REFERENCES `core_terms`(`id`),
	CONSTRAINT "rehearsals_report_notes_body" CHECK(length("body") BETWEEN 1 AND 2000),
	CONSTRAINT "rehearsals_report_notes_done" CHECK("done_at" IS NULL OR "is_action" = 1)
);
--> statement-breakpoint
CREATE TABLE `rehearsals_reports` (
	`id` text PRIMARY KEY,
	`call_id` text NOT NULL,
	`summary` text,
	`written_by` text NOT NULL,
	`state` text DEFAULT 'draft' NOT NULL,
	`sent_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_rehearsals_reports_call_id_rehearsals_calls_id_fk` FOREIGN KEY (`call_id`) REFERENCES `rehearsals_calls`(`id`),
	CONSTRAINT "rehearsals_reports_summary" CHECK("summary" IS NULL OR length("summary") <= 4000),
	CONSTRAINT "rehearsals_reports_state" CHECK("state" IN ('draft', 'sent'))
);
--> statement-breakpoint
CREATE TABLE `rehearsals_schedules` (
	`id` text PRIMARY KEY,
	`production_id` text NOT NULL,
	`first_date` text NOT NULL,
	`last_date` text NOT NULL,
	`default_bookable_id` text,
	`default_place` text,
	`default_start` text,
	`default_length_minutes` integer,
	`team_sees` text,
	`next_sheet_number` integer DEFAULT 1 NOT NULL,
	`state` text DEFAULT 'active' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_rehearsals_schedules_production_id_core_productions_id_fk` FOREIGN KEY (`production_id`) REFERENCES `core_productions`(`id`),
	CONSTRAINT `fk_rehearsals_schedules_default_bookable_id_spaces_bookables_id_fk` FOREIGN KEY (`default_bookable_id`) REFERENCES `spaces_bookables`(`id`),
	CONSTRAINT "rehearsals_schedules_period" CHECK("last_date" >= "first_date"),
	CONSTRAINT "rehearsals_schedules_place" CHECK("default_place" IS NULL OR length("default_place") <= 200),
	CONSTRAINT "rehearsals_schedules_start" CHECK("default_start" IS NULL OR "default_start" GLOB '[0-2][0-9]:[0-5][0-9]'),
	CONSTRAINT "rehearsals_schedules_length" CHECK("default_length_minutes" IS NULL OR "default_length_minutes" > 0),
	CONSTRAINT "rehearsals_schedules_team_sees" CHECK("team_sees" IS NULL OR "team_sees" IN ('full', 'own')),
	CONSTRAINT "rehearsals_schedules_state" CHECK("state" IN ('active', 'closed'))
);
--> statement-breakpoint
CREATE TABLE `rehearsals_sheets` (
	`id` text PRIMARY KEY,
	`schedule_id` text NOT NULL,
	`number` integer NOT NULL,
	`covers_from` text NOT NULL,
	`covers_to` text NOT NULL,
	`message` text,
	`issued_by` text NOT NULL,
	`issued_at` integer NOT NULL,
	`calls_published` integer NOT NULL,
	`people_told` integer NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_rehearsals_sheets_schedule_id_rehearsals_schedules_id_fk` FOREIGN KEY (`schedule_id`) REFERENCES `rehearsals_schedules`(`id`),
	CONSTRAINT "rehearsals_sheets_covers" CHECK("covers_to" >= "covers_from"),
	CONSTRAINT "rehearsals_sheets_message" CHECK("message" IS NULL OR length("message") <= 1000)
);
--> statement-breakpoint
CREATE TABLE `rehearsals_unit_people` (
	`unit_id` text NOT NULL,
	`account_id` text NOT NULL,
	`part` text,
	`created_at` integer NOT NULL,
	CONSTRAINT `rehearsals_unit_people_pk` PRIMARY KEY(`unit_id`, `account_id`),
	CONSTRAINT `fk_rehearsals_unit_people_unit_id_rehearsals_units_id_fk` FOREIGN KEY (`unit_id`) REFERENCES `rehearsals_units`(`id`),
	CONSTRAINT "rehearsals_unit_people_part" CHECK("part" IS NULL OR length("part") <= 60)
);
--> statement-breakpoint
CREATE TABLE `rehearsals_units` (
	`id` text PRIMARY KEY,
	`schedule_id` text NOT NULL,
	`label` text NOT NULL,
	`name` text,
	`group_label` text,
	`pages` text,
	`minutes` integer,
	`sort` integer DEFAULT 0 NOT NULL,
	`state` text DEFAULT 'active' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_rehearsals_units_schedule_id_rehearsals_schedules_id_fk` FOREIGN KEY (`schedule_id`) REFERENCES `rehearsals_schedules`(`id`),
	CONSTRAINT "rehearsals_units_label_length" CHECK(length("label") BETWEEN 1 AND 40),
	CONSTRAINT "rehearsals_units_name" CHECK("name" IS NULL OR length("name") <= 120),
	CONSTRAINT "rehearsals_units_group" CHECK("group_label" IS NULL OR length("group_label") <= 40),
	CONSTRAINT "rehearsals_units_pages" CHECK("pages" IS NULL OR length("pages") <= 20),
	CONSTRAINT "rehearsals_units_minutes" CHECK("minutes" IS NULL OR "minutes" > 0),
	CONSTRAINT "rehearsals_units_state" CHECK("state" IN ('active', 'cut'))
);
--> statement-breakpoint
ALTER TABLE `inventory_loans` ADD `more_time_on` text;--> statement-breakpoint
ALTER TABLE `spaces_bookables` ADD `origin` text;--> statement-breakpoint
CREATE UNIQUE INDEX `rehearsals_call_people_called` ON `rehearsals_call_people` (`call_id`,`account_id`);--> statement-breakpoint
CREATE INDEX `rehearsals_call_people_account` ON `rehearsals_call_people` (`account_id`,`call_id`);--> statement-breakpoint
CREATE INDEX `rehearsals_call_people_attendance` ON `rehearsals_call_people` (`call_id`,`attendance`);--> statement-breakpoint
CREATE INDEX `rehearsals_calls_production` ON `rehearsals_calls` (`production_id`,`starts_at`);--> statement-breakpoint
CREATE INDEX `rehearsals_calls_sweep` ON `rehearsals_calls` (`state`,`starts_at`);--> statement-breakpoint
CREATE INDEX `rehearsals_calls_bookable` ON `rehearsals_calls` (`bookable_id`,`starts_at`);--> statement-breakpoint
CREATE INDEX `rehearsals_calls_schedule` ON `rehearsals_calls` (`schedule_id`,`state`);--> statement-breakpoint
CREATE INDEX `rehearsals_report_notes_report` ON `rehearsals_report_notes` (`report_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `rehearsals_reports_call` ON `rehearsals_reports` (`call_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `rehearsals_schedules_production` ON `rehearsals_schedules` (`production_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `rehearsals_sheets_number` ON `rehearsals_sheets` (`schedule_id`,`number`);--> statement-breakpoint
CREATE INDEX `rehearsals_unit_people_account` ON `rehearsals_unit_people` (`account_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `rehearsals_units_label` ON `rehearsals_units` (`schedule_id`,lower("label"));--> statement-breakpoint
CREATE UNIQUE INDEX `spaces_bookables_origin` ON `spaces_bookables` (`origin`) WHERE origin IS NOT NULL;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `rehearsals_sheets_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `rehearsals_sheets_append_only_delete` BEFORE DELETE ON `rehearsals_sheets` BEGIN SELECT RAISE(ABORT, 'append-only: rehearsals_sheets'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `rehearsals_sheets_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `rehearsals_sheets_append_only_update` BEFORE UPDATE ON `rehearsals_sheets` WHEN NOT (NEW.`id` IS OLD.`id` AND NEW.`schedule_id` IS OLD.`schedule_id` AND NEW.`number` IS OLD.`number` AND NEW.`covers_from` IS OLD.`covers_from` AND NEW.`covers_to` IS OLD.`covers_to` AND (NEW.`message` IS OLD.`message` OR NEW.`message` IS '[removed]') AND NEW.`issued_by` IS OLD.`issued_by` AND NEW.`issued_at` IS OLD.`issued_at` AND NEW.`calls_published` IS OLD.`calls_published` AND NEW.`people_told` IS OLD.`people_told` AND NEW.`created_at` IS OLD.`created_at`) BEGIN SELECT RAISE(ABORT, 'append-only: rehearsals_sheets'); END;
