CREATE TABLE `governance_bodies` (
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`description` text,
	`listed` integer DEFAULT true NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`archived_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "governance_bodies_name_length" CHECK(length("name") BETWEEN 1 AND 60),
	CONSTRAINT "governance_bodies_description" CHECK("description" IS NULL OR length("description") <= 500)
);
--> statement-breakpoint
CREATE TABLE `governance_posts` (
	`id` text PRIMARY KEY,
	`body_id` text NOT NULL,
	`key` text NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`role_address` text,
	`seats` integer DEFAULT 1 NOT NULL,
	`electable` integer DEFAULT false NOT NULL,
	`term_rule` text NOT NULL,
	`term_days` integer,
	`requirements` text DEFAULT '[]' NOT NULL,
	`listed` integer DEFAULT true NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`archived_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_governance_posts_body_id_governance_bodies_id_fk` FOREIGN KEY (`body_id`) REFERENCES `governance_bodies`(`id`),
	CONSTRAINT "governance_posts_key_shape" CHECK(length("key") BETWEEN 1 AND 40 AND "key" NOT GLOB '*[^a-z0-9-]*'),
	CONSTRAINT "governance_posts_name_length" CHECK(length("name") BETWEEN 1 AND 80),
	CONSTRAINT "governance_posts_description" CHECK("description" IS NULL OR length("description") <= 1000),
	CONSTRAINT "governance_posts_role_address" CHECK("role_address" IS NULL OR length("role_address") <= 254),
	CONSTRAINT "governance_posts_seats" CHECK("seats" BETWEEN 1 AND 20),
	CONSTRAINT "governance_posts_rule" CHECK("term_rule" IN ('year_end', 'days', 'open')),
	CONSTRAINT "governance_posts_days" CHECK(("term_rule" = 'days') = ("term_days" IS NOT NULL) AND ("term_days" IS NULL OR "term_days" BETWEEN 1 AND 3650)),
	CONSTRAINT "governance_posts_requirements" CHECK(json_array_length("requirements") <= 5)
);
--> statement-breakpoint
CREATE TABLE `governance_term_ends` (
	`term_id` text PRIMARY KEY NOT NULL,
	`ended_on` text NOT NULL,
	`reason` text NOT NULL,
	`ended_by` text,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_governance_term_ends_term_id_governance_terms_id_fk` FOREIGN KEY (`term_id`) REFERENCES `governance_terms`(`id`),
	CONSTRAINT "governance_term_ends_reason" CHECK("reason" IN ('resigned', 'removed', 'replaced', 'recorded-in-error', 'other')),
	CONSTRAINT "governance_term_ends_day" CHECK("ended_on" GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]')
);
--> statement-breakpoint
CREATE TABLE `governance_term_listings` (
	`term_id` text PRIMARY KEY NOT NULL,
	`show_name` integer DEFAULT false NOT NULL,
	`display_name` text,
	`bio` text,
	`agreed_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_governance_term_listings_term_id_governance_terms_id_fk` FOREIGN KEY (`term_id`) REFERENCES `governance_terms`(`id`),
	CONSTRAINT "governance_term_listings_name" CHECK("display_name" IS NULL OR length("display_name") BETWEEN 1 AND 80),
	CONSTRAINT "governance_term_listings_bio" CHECK("bio" IS NULL OR length("bio") <= 600)
);
--> statement-breakpoint
CREATE TABLE `governance_terms` (
	`id` text PRIMARY KEY,
	`post_id` text NOT NULL,
	`account_id` text NOT NULL,
	`capacity` text NOT NULL,
	`starts_on` text NOT NULL,
	`ends_on` text,
	`source` text,
	`recorded_by` text NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_governance_terms_post_id_governance_posts_id_fk` FOREIGN KEY (`post_id`) REFERENCES `governance_posts`(`id`),
	CONSTRAINT "governance_terms_capacity" CHECK("capacity" IN ('elected', 'appointed', 'co-opted', 'acting')),
	CONSTRAINT "governance_terms_starts" CHECK("starts_on" GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
	CONSTRAINT "governance_terms_ends_after" CHECK("ends_on" IS NULL OR ("ends_on" GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]' AND "ends_on" >= "starts_on")),
	CONSTRAINT "governance_terms_source" CHECK("source" IS NULL OR length("source") <= 120)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `governance_bodies_name` ON `governance_bodies` (`name`) WHERE archived_at IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `governance_posts_key` ON `governance_posts` (`key`);--> statement-breakpoint
CREATE INDEX `governance_posts_body` ON `governance_posts` (`body_id`,`sort_order`);--> statement-breakpoint
CREATE INDEX `governance_terms_post` ON `governance_terms` (`post_id`,`starts_on`);--> statement-breakpoint
CREATE INDEX `governance_terms_account` ON `governance_terms` (`account_id`);--> statement-breakpoint
CREATE INDEX `governance_terms_ends` ON `governance_terms` (`ends_on`);
--> statement-breakpoint
DROP TRIGGER IF EXISTS `governance_terms_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `governance_terms_append_only_delete` BEFORE DELETE ON `governance_terms` BEGIN SELECT RAISE(ABORT, 'append-only: governance_terms'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `governance_terms_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `governance_terms_append_only_update` BEFORE UPDATE ON `governance_terms` WHEN NOT (NEW.`id` IS OLD.`id` AND NEW.`post_id` IS OLD.`post_id` AND NEW.`account_id` IS OLD.`account_id` AND NEW.`capacity` IS OLD.`capacity` AND NEW.`starts_on` IS OLD.`starts_on` AND NEW.`ends_on` IS OLD.`ends_on` AND NEW.`source` IS OLD.`source` AND NEW.`recorded_by` IS OLD.`recorded_by` AND NEW.`created_at` IS OLD.`created_at`) BEGIN SELECT RAISE(ABORT, 'append-only: governance_terms'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `governance_term_ends_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `governance_term_ends_append_only_delete` BEFORE DELETE ON `governance_term_ends` BEGIN SELECT RAISE(ABORT, 'append-only: governance_term_ends'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `governance_term_ends_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `governance_term_ends_append_only_update` BEFORE UPDATE ON `governance_term_ends` WHEN NOT (NEW.`term_id` IS OLD.`term_id` AND NEW.`ended_on` IS OLD.`ended_on` AND NEW.`reason` IS OLD.`reason` AND NEW.`ended_by` IS OLD.`ended_by` AND NEW.`created_at` IS OLD.`created_at`) BEGIN SELECT RAISE(ABORT, 'append-only: governance_term_ends'); END;
