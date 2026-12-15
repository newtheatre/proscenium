ALTER TABLE `front_of_house_assignments` ADD `shadowing` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `front_of_house_assignments` ADD `shadow_confirmed_by` text;--> statement-breakpoint
ALTER TABLE `front_of_house_assignments` ADD `shadow_confirmed_at` integer;--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_front_of_house_assignments` (
	`id` text PRIMARY KEY,
	`shift_id` text NOT NULL,
	`account_id` text NOT NULL,
	`state` text NOT NULL,
	`source` text NOT NULL,
	`assigned_by` text,
	`confirmed_at` integer,
	`checked_in_at` integer,
	`checked_out_at` integer,
	`ended_at` integer,
	`ended_by` text,
	`release_reason` text,
	`minutes_worked` integer,
	`reminded` integer DEFAULT 0 NOT NULL,
	`moved_at` integer,
	`freed_by_merge` text,
	`shadowing` integer DEFAULT false NOT NULL,
	`shadow_confirmed_by` text,
	`shadow_confirmed_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_front_of_house_assignments_shift_id_front_of_house_shifts_id_fk` FOREIGN KEY (`shift_id`) REFERENCES `front_of_house_shifts`(`id`),
	CONSTRAINT "front_of_house_assignments_state" CHECK("state" IN ('requested', 'confirmed', 'release_requested', 'checked_in', 'worked', 'no_show', 'declined', 'withdrawn', 'released', 'removed')),
	CONSTRAINT "front_of_house_assignments_source" CHECK("source" IN ('sign-up', 'assigned', 'cover')),
	CONSTRAINT "front_of_house_assignments_reason" CHECK("release_reason" IS NULL OR length("release_reason") <= 300),
	CONSTRAINT "front_of_house_assignments_minutes" CHECK("minutes_worked" IS NULL OR "minutes_worked" >= 0),
	CONSTRAINT "front_of_house_assignments_shadow" CHECK(("shadow_confirmed_at" IS NULL) = ("shadow_confirmed_by" IS NULL) AND ("shadow_confirmed_at" IS NULL OR "shadowing" = 1))
);
--> statement-breakpoint
INSERT INTO `__new_front_of_house_assignments`(`id`, `shift_id`, `account_id`, `state`, `source`, `assigned_by`, `confirmed_at`, `checked_in_at`, `checked_out_at`, `ended_at`, `ended_by`, `release_reason`, `minutes_worked`, `reminded`, `moved_at`, `freed_by_merge`, `created_at`, `updated_at`) SELECT `id`, `shift_id`, `account_id`, `state`, `source`, `assigned_by`, `confirmed_at`, `checked_in_at`, `checked_out_at`, `ended_at`, `ended_by`, `release_reason`, `minutes_worked`, `reminded`, `moved_at`, `freed_by_merge`, `created_at`, `updated_at` FROM `front_of_house_assignments`;--> statement-breakpoint
DROP TABLE `front_of_house_assignments`;--> statement-breakpoint
ALTER TABLE `__new_front_of_house_assignments` RENAME TO `front_of_house_assignments`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `front_of_house_assignments_live` ON `front_of_house_assignments` (`shift_id`,`account_id`) WHERE state IN ('requested', 'confirmed', 'release_requested', 'checked_in');--> statement-breakpoint
CREATE INDEX `front_of_house_assignments_account` ON `front_of_house_assignments` (`account_id`,`state`);