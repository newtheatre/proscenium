CREATE TABLE `fundraising_declaration_ends` (
	`declaration_id` text PRIMARY KEY,
	`ends_on` text NOT NULL,
	`reason` text NOT NULL,
	`recorded_by` text,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_fundraising_declaration_ends_declaration_id_fundraising_declarations_id_fk` FOREIGN KEY (`declaration_id`) REFERENCES `fundraising_declarations`(`id`),
	CONSTRAINT "fundraising_declaration_ends_reason" CHECK("reason" IN ('donor-cancelled', 'superseded', 'not-a-taxpayer', 'entered-in-error'))
);
--> statement-breakpoint
CREATE TABLE `fundraising_declarations` (
	`id` text PRIMARY KEY,
	`account_id` text,
	`contact_email` text,
	`title` text,
	`first_name` text,
	`last_name` text,
	`house` text,
	`postcode` text,
	`address` text,
	`overseas` integer DEFAULT false NOT NULL,
	`kind` text NOT NULL,
	`donation_id` text,
	`covers_from` text NOT NULL,
	`made_on` text NOT NULL,
	`method` text NOT NULL,
	`wording_version_id` text NOT NULL,
	`evidence_file_id` text,
	`record_sent_at` integer,
	`supersedes_id` text,
	`recorded_by` text,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_fundraising_declarations_donation_id_fundraising_donations_id_fk` FOREIGN KEY (`donation_id`) REFERENCES `fundraising_donations`(`id`),
	CONSTRAINT `fk_fundraising_declarations_wording_version_id_core_policy_versions_id_fk` FOREIGN KEY (`wording_version_id`) REFERENCES `core_policy_versions`(`id`),
	CONSTRAINT `fk_fundraising_declarations_evidence_file_id_core_files_id_fk` FOREIGN KEY (`evidence_file_id`) REFERENCES `core_files`(`id`),
	CONSTRAINT `fk_fundraising_declarations_supersedes_id_fundraising_declarations_id_fk` FOREIGN KEY (`supersedes_id`) REFERENCES `fundraising_declarations`(`id`),
	CONSTRAINT "fundraising_declarations_kind" CHECK("kind" IN ('single', 'enduring')),
	CONSTRAINT "fundraising_declarations_method" CHECK("method" IN ('online', 'paper', 'oral')),
	CONSTRAINT "fundraising_declarations_single" CHECK("kind" <> 'single' OR "donation_id" IS NOT NULL),
	CONSTRAINT "fundraising_declarations_title" CHECK("title" IS NULL OR length("title") <= 4),
	CONSTRAINT "fundraising_declarations_names" CHECK(("first_name" IS NULL OR length("first_name") <= 35) AND ("last_name" IS NULL OR length("last_name") <= 35))
);
--> statement-breakpoint
ALTER TABLE `fundraising_donations` ADD `gift_aid_link_hash` text;--> statement-breakpoint
CREATE UNIQUE INDEX `fundraising_declarations_donation` ON `fundraising_declarations` (`donation_id`) WHERE donation_id IS NOT NULL;--> statement-breakpoint
CREATE INDEX `fundraising_declarations_account` ON `fundraising_declarations` (`account_id`,`covers_from`);--> statement-breakpoint
CREATE INDEX `fundraising_declarations_email` ON `fundraising_declarations` (`contact_email`);--> statement-breakpoint
CREATE UNIQUE INDEX `fundraising_donations_gift_aid_link` ON `fundraising_donations` (`gift_aid_link_hash`) WHERE gift_aid_link_hash IS NOT NULL;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `fundraising_declarations_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `fundraising_declarations_append_only_delete` BEFORE DELETE ON `fundraising_declarations` BEGIN SELECT RAISE(ABORT, 'append-only: fundraising_declarations'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `fundraising_declarations_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `fundraising_declarations_append_only_update` BEFORE UPDATE ON `fundraising_declarations` WHEN NOT (NEW.`id` IS OLD.`id` AND NEW.`account_id` IS OLD.`account_id` AND (NEW.`contact_email` IS OLD.`contact_email` OR NEW.`contact_email` IS NULL) AND (NEW.`title` IS OLD.`title` OR NEW.`title` IS NULL) AND (NEW.`first_name` IS OLD.`first_name` OR NEW.`first_name` IS NULL) AND (NEW.`last_name` IS OLD.`last_name` OR NEW.`last_name` IS NULL) AND (NEW.`house` IS OLD.`house` OR NEW.`house` IS NULL) AND (NEW.`postcode` IS OLD.`postcode` OR NEW.`postcode` IS NULL) AND (NEW.`address` IS OLD.`address` OR NEW.`address` IS NULL) AND NEW.`overseas` IS OLD.`overseas` AND NEW.`kind` IS OLD.`kind` AND NEW.`donation_id` IS OLD.`donation_id` AND NEW.`covers_from` IS OLD.`covers_from` AND NEW.`made_on` IS OLD.`made_on` AND NEW.`method` IS OLD.`method` AND NEW.`wording_version_id` IS OLD.`wording_version_id` AND NEW.`evidence_file_id` IS OLD.`evidence_file_id` AND NEW.`record_sent_at` IS OLD.`record_sent_at` AND NEW.`supersedes_id` IS OLD.`supersedes_id` AND NEW.`recorded_by` IS OLD.`recorded_by` AND NEW.`created_at` IS OLD.`created_at`) BEGIN SELECT RAISE(ABORT, 'append-only: fundraising_declarations'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `fundraising_declaration_ends_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `fundraising_declaration_ends_append_only_delete` BEFORE DELETE ON `fundraising_declaration_ends` BEGIN SELECT RAISE(ABORT, 'append-only: fundraising_declaration_ends'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `fundraising_declaration_ends_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `fundraising_declaration_ends_append_only_update` BEFORE UPDATE ON `fundraising_declaration_ends` WHEN NOT (NEW.`declaration_id` IS OLD.`declaration_id` AND NEW.`ends_on` IS OLD.`ends_on` AND NEW.`reason` IS OLD.`reason` AND NEW.`recorded_by` IS OLD.`recorded_by` AND NEW.`created_at` IS OLD.`created_at`) BEGIN SELECT RAISE(ABORT, 'append-only: fundraising_declaration_ends'); END;
