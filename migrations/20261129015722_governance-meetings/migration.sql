CREATE TABLE `governance_meeting_attendance` (
	`meeting_id` text NOT NULL,
	`account_id` text NOT NULL,
	`expected` integer NOT NULL,
	`status` text DEFAULT 'expected' NOT NULL,
	`recorded_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `governance_meeting_attendance_pk` PRIMARY KEY(`meeting_id`, `account_id`),
	CONSTRAINT `fk_governance_meeting_attendance_meeting_id_governance_meetings_id_fk` FOREIGN KEY (`meeting_id`) REFERENCES `governance_meetings`(`id`),
	CONSTRAINT "governance_meeting_attendance_status" CHECK("status" IN ('expected', 'apologies', 'present', 'absent'))
);
--> statement-breakpoint
CREATE TABLE `governance_meeting_items` (
	`id` text PRIMARY KEY,
	`meeting_id` text NOT NULL,
	`position` integer NOT NULL,
	`standard` text,
	`title` text NOT NULL,
	`presenter_post_id` text,
	`presenter_account_id` text,
	`notes` text,
	`reserved` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_governance_meeting_items_meeting_id_governance_meetings_id_fk` FOREIGN KEY (`meeting_id`) REFERENCES `governance_meetings`(`id`),
	CONSTRAINT `fk_governance_meeting_items_presenter_post_id_governance_posts_id_fk` FOREIGN KEY (`presenter_post_id`) REFERENCES `governance_posts`(`id`),
	CONSTRAINT "governance_meeting_items_standard_list" CHECK("standard" IS NULL OR "standard" IN ('apologies', 'last_minutes', 'matters_arising')),
	CONSTRAINT "governance_meeting_items_title" CHECK(length("title") BETWEEN 1 AND 200),
	CONSTRAINT "governance_meeting_items_presenter" CHECK("presenter_post_id" IS NULL OR "presenter_account_id" IS NULL),
	CONSTRAINT "governance_meeting_items_notes" CHECK("notes" IS NULL OR length("notes") <= 4000)
);
--> statement-breakpoint
CREATE TABLE `governance_meetings` (
	`id` text PRIMARY KEY,
	`body_id` text NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`starts_at` integer NOT NULL,
	`ends_at` integer NOT NULL,
	`space_id` text,
	`place` text,
	`online_link` text,
	`state` text DEFAULT 'draft' NOT NULL,
	`late_notice_reason` text,
	`agenda_sent_at` integer,
	`quorum_met` integer,
	`minutes_document_id` text,
	`cancel_reason` text,
	`created_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_governance_meetings_body_id_governance_bodies_id_fk` FOREIGN KEY (`body_id`) REFERENCES `governance_bodies`(`id`),
	CONSTRAINT `fk_governance_meetings_space_id_core_spaces_id_fk` FOREIGN KEY (`space_id`) REFERENCES `core_spaces`(`id`),
	CONSTRAINT `fk_governance_meetings_minutes_document_id_governance_documents_id_fk` FOREIGN KEY (`minutes_document_id`) REFERENCES `governance_documents`(`id`),
	CONSTRAINT "governance_meetings_kind" CHECK("kind" IN ('ordinary', 'annual', 'extraordinary')),
	CONSTRAINT "governance_meetings_state_list" CHECK("state" IN ('draft', 'agenda_sent', 'held', 'minutes_approved', 'cancelled')),
	CONSTRAINT "governance_meetings_title" CHECK(length("title") BETWEEN 1 AND 200),
	CONSTRAINT "governance_meetings_times" CHECK("ends_at" > "starts_at"),
	CONSTRAINT "governance_meetings_place" CHECK("place" IS NULL OR length("place") <= 200),
	CONSTRAINT "governance_meetings_link" CHECK("online_link" IS NULL OR (length("online_link") <= 500 AND "online_link" LIKE 'https://%')),
	CONSTRAINT "governance_meetings_late" CHECK("late_notice_reason" IS NULL OR length("late_notice_reason") <= 500),
	CONSTRAINT "governance_meetings_cancel" CHECK(("state" = 'cancelled') = ("cancel_reason" IS NOT NULL) AND ("cancel_reason" IS NULL OR length("cancel_reason") <= 500)),
	CONSTRAINT "governance_meetings_sent" CHECK(("state" = 'draft') = ("agenda_sent_at" IS NULL) OR "state" = 'cancelled')
);
--> statement-breakpoint
ALTER TABLE `governance_bodies` ADD `quorum` integer;--> statement-breakpoint
ALTER TABLE `governance_bodies` ADD `minutes_post_id` text;--> statement-breakpoint
CREATE INDEX `governance_meeting_attendance_account` ON `governance_meeting_attendance` (`account_id`);--> statement-breakpoint
CREATE INDEX `governance_meeting_items_meeting` ON `governance_meeting_items` (`meeting_id`,`position`);--> statement-breakpoint
CREATE UNIQUE INDEX `governance_meeting_items_standard` ON `governance_meeting_items` (`meeting_id`,`standard`) WHERE standard IS NOT NULL;--> statement-breakpoint
CREATE INDEX `governance_meetings_body` ON `governance_meetings` (`body_id`,`starts_at`);--> statement-breakpoint
CREATE INDEX `governance_meetings_state` ON `governance_meetings` (`state`,`starts_at`);