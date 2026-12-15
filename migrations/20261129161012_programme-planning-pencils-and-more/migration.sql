CREATE TABLE `programme_planning_acknowledgements` (
	`id` text PRIMARY KEY,
	`plan_id` text NOT NULL,
	`warning_key` text NOT NULL,
	`withdrawn` integer DEFAULT false NOT NULL,
	`note` text,
	`by` text NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_programme_planning_acknowledgements_plan_id_programme_planning_plans_id_fk` FOREIGN KEY (`plan_id`) REFERENCES `programme_planning_plans`(`id`),
	CONSTRAINT "programme_planning_acknowledgements_key_length" CHECK(length("warning_key") BETWEEN 1 AND 120),
	CONSTRAINT "programme_planning_acknowledgements_note" CHECK("note" IS NULL OR length("note") <= 300)
);
--> statement-breakpoint
CREATE TABLE `programme_planning_entry_needs` (
	`entry_id` text NOT NULL,
	`term_id` text NOT NULL,
	`level` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `programme_planning_entry_needs_pk` PRIMARY KEY(`entry_id`, `term_id`),
	CONSTRAINT `fk_programme_planning_entry_needs_entry_id_programme_planning_entries_id_fk` FOREIGN KEY (`entry_id`) REFERENCES `programme_planning_entries`(`id`),
	CONSTRAINT `fk_programme_planning_entry_needs_term_id_core_terms_id_fk` FOREIGN KEY (`term_id`) REFERENCES `core_terms`(`id`),
	CONSTRAINT "programme_planning_entry_needs_level" CHECK("level" IN ('required', 'preferred'))
);
--> statement-breakpoint
CREATE TABLE `programme_planning_entry_windows` (
	`id` text PRIMARY KEY,
	`entry_id` text NOT NULL,
	`kind` text NOT NULL,
	`starts_at` integer NOT NULL,
	`ends_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_programme_planning_entry_windows_entry_id_programme_planning_entries_id_fk` FOREIGN KEY (`entry_id`) REFERENCES `programme_planning_entries`(`id`),
	CONSTRAINT "programme_planning_entry_windows_kind" CHECK("kind" IN ('can', 'cannot', 'prefer')),
	CONSTRAINT "programme_planning_entry_windows_times" CHECK("ends_at" > "starts_at")
);
--> statement-breakpoint
CREATE TABLE `programme_planning_notices` (
	`id` text PRIMARY KEY,
	`entry_id` text NOT NULL,
	`kind` text NOT NULL,
	`recipients` integer NOT NULL,
	`fingerprint` text NOT NULL,
	`sent_by` text,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_programme_planning_notices_entry_id_programme_planning_entries_id_fk` FOREIGN KEY (`entry_id`) REFERENCES `programme_planning_entries`(`id`),
	CONSTRAINT "programme_planning_notices_kind" CHECK("kind" IN ('slots', 'changed', 'cancelled')),
	CONSTRAINT "programme_planning_notices_fingerprint" CHECK(length("fingerprint") <= 64)
);
--> statement-breakpoint
CREATE TABLE `programme_planning_offered_slots` (
	`id` text PRIMARY KEY,
	`plan_id` text NOT NULL,
	`label` text NOT NULL,
	`space_id` text NOT NULL,
	`first_day` text NOT NULL,
	`last_day` text NOT NULL,
	`pattern` text NOT NULL,
	`takes` integer DEFAULT 1 NOT NULL,
	`sort` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_programme_planning_offered_slots_plan_id_programme_planning_plans_id_fk` FOREIGN KEY (`plan_id`) REFERENCES `programme_planning_plans`(`id`),
	CONSTRAINT `fk_programme_planning_offered_slots_space_id_core_spaces_id_fk` FOREIGN KEY (`space_id`) REFERENCES `core_spaces`(`id`),
	CONSTRAINT "programme_planning_offered_slots_label_length" CHECK(length("label") BETWEEN 1 AND 60),
	CONSTRAINT "programme_planning_offered_slots_days" CHECK("last_day" >= "first_day"),
	CONSTRAINT "programme_planning_offered_slots_takes" CHECK("takes" BETWEEN 1 AND 20)
);
--> statement-breakpoint
CREATE TABLE `programme_planning_pencils` (
	`id` text PRIMARY KEY,
	`entry_id` text NOT NULL,
	`space_id` text NOT NULL,
	`starts_at` integer NOT NULL,
	`ends_at` integer NOT NULL,
	`line_up_of` text,
	`offered_slot_id` text,
	`option` integer DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_programme_planning_pencils_entry_id_programme_planning_entries_id_fk` FOREIGN KEY (`entry_id`) REFERENCES `programme_planning_entries`(`id`),
	CONSTRAINT `fk_programme_planning_pencils_space_id_core_spaces_id_fk` FOREIGN KEY (`space_id`) REFERENCES `core_spaces`(`id`),
	CONSTRAINT `fk_programme_planning_pencils_line_up_of_core_performances_id_fk` FOREIGN KEY (`line_up_of`) REFERENCES `core_performances`(`id`),
	CONSTRAINT `fk_programme_planning_pencils_offered_slot_id_programme_planning_offered_slots_id_fk` FOREIGN KEY (`offered_slot_id`) REFERENCES `programme_planning_offered_slots`(`id`),
	CONSTRAINT "programme_planning_pencils_times" CHECK("ends_at" > "starts_at"),
	CONSTRAINT "programme_planning_pencils_option" CHECK("option" BETWEEN 1 AND 3)
);
--> statement-breakpoint
CREATE TABLE `programme_planning_slot_choices` (
	`entry_id` text NOT NULL,
	`offered_slot_id` text NOT NULL,
	`rank` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `programme_planning_slot_choices_pk` PRIMARY KEY(`entry_id`, `offered_slot_id`),
	CONSTRAINT `fk_programme_planning_slot_choices_entry_id_programme_planning_entries_id_fk` FOREIGN KEY (`entry_id`) REFERENCES `programme_planning_entries`(`id`),
	CONSTRAINT `fk_programme_planning_slot_choices_offered_slot_id_programme_planning_offered_slots_id_fk` FOREIGN KEY (`offered_slot_id`) REFERENCES `programme_planning_offered_slots`(`id`),
	CONSTRAINT "programme_planning_slot_choices_rank_range" CHECK("rank" BETWEEN 1 AND 10)
);
--> statement-breakpoint
CREATE TABLE `programme_planning_space_features` (
	`space_id` text NOT NULL,
	`term_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `programme_planning_space_features_pk` PRIMARY KEY(`space_id`, `term_id`),
	CONSTRAINT `fk_programme_planning_space_features_space_id_core_spaces_id_fk` FOREIGN KEY (`space_id`) REFERENCES `core_spaces`(`id`),
	CONSTRAINT `fk_programme_planning_space_features_term_id_core_terms_id_fk` FOREIGN KEY (`term_id`) REFERENCES `core_terms`(`id`)
);
--> statement-breakpoint
CREATE TABLE `programme_planning_space_profiles` (
	`space_id` text PRIMARY KEY NOT NULL,
	`changeover_minutes` integer,
	`on_board` integer DEFAULT true NOT NULL,
	`board_order` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_programme_planning_space_profiles_space_id_core_spaces_id_fk` FOREIGN KEY (`space_id`) REFERENCES `core_spaces`(`id`),
	CONSTRAINT "programme_planning_space_profiles_changeover" CHECK("changeover_minutes" IS NULL OR "changeover_minutes" BETWEEN 0 AND 720)
);
--> statement-breakpoint
CREATE INDEX `programme_planning_acknowledgements_key` ON `programme_planning_acknowledgements` (`plan_id`,`warning_key`);--> statement-breakpoint
CREATE INDEX `programme_planning_entry_windows_entry` ON `programme_planning_entry_windows` (`entry_id`,`starts_at`);--> statement-breakpoint
CREATE INDEX `programme_planning_notices_entry` ON `programme_planning_notices` (`entry_id`,`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `programme_planning_offered_slots_label` ON `programme_planning_offered_slots` (`plan_id`,lower("label"));--> statement-breakpoint
CREATE INDEX `programme_planning_pencils_entry` ON `programme_planning_pencils` (`entry_id`);--> statement-breakpoint
CREATE INDEX `programme_planning_pencils_space` ON `programme_planning_pencils` (`space_id`,`starts_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `programme_planning_slot_choices_rank` ON `programme_planning_slot_choices` (`entry_id`,`rank`);
--> statement-breakpoint
DROP TRIGGER IF EXISTS `programme_planning_acknowledgements_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `programme_planning_acknowledgements_append_only_delete` BEFORE DELETE ON `programme_planning_acknowledgements` BEGIN SELECT RAISE(ABORT, 'append-only: programme_planning_acknowledgements'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `programme_planning_acknowledgements_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `programme_planning_acknowledgements_append_only_update` BEFORE UPDATE ON `programme_planning_acknowledgements` WHEN NOT (NEW.`id` IS OLD.`id` AND NEW.`plan_id` IS OLD.`plan_id` AND NEW.`warning_key` IS OLD.`warning_key` AND NEW.`withdrawn` IS OLD.`withdrawn` AND (NEW.`note` IS OLD.`note` OR NEW.`note` IS '[removed]') AND NEW.`by` IS OLD.`by` AND NEW.`created_at` IS OLD.`created_at`) BEGIN SELECT RAISE(ABORT, 'append-only: programme_planning_acknowledgements'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `programme_planning_notices_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `programme_planning_notices_append_only_delete` BEFORE DELETE ON `programme_planning_notices` BEGIN SELECT RAISE(ABORT, 'append-only: programme_planning_notices'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `programme_planning_notices_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `programme_planning_notices_append_only_update` BEFORE UPDATE ON `programme_planning_notices` WHEN NOT (NEW.`id` IS OLD.`id` AND NEW.`entry_id` IS OLD.`entry_id` AND NEW.`kind` IS OLD.`kind` AND NEW.`recipients` IS OLD.`recipients` AND NEW.`fingerprint` IS OLD.`fingerprint` AND NEW.`sent_by` IS OLD.`sent_by` AND NEW.`created_at` IS OLD.`created_at`) BEGIN SELECT RAISE(ABORT, 'append-only: programme_planning_notices'); END;
