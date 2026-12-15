CREATE TABLE `invoicing_export_schedules` (
	`id` text PRIMARY KEY,
	`profile_id` text NOT NULL,
	`cadence` text NOT NULL,
	`on_day` integer NOT NULL,
	`send_at` text NOT NULL,
	`period_rule` text NOT NULL,
	`next_due_at` integer,
	`send_to` text NOT NULL,
	`only_closed` integer DEFAULT true NOT NULL,
	`paused_at` integer,
	`created_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_invoicing_export_schedules_profile_id_invoicing_export_profiles_id_fk` FOREIGN KEY (`profile_id`) REFERENCES `invoicing_export_profiles`(`id`),
	CONSTRAINT "invoicing_export_schedules_cadence" CHECK("cadence" IN ('weekly', 'monthly')),
	CONSTRAINT "invoicing_export_schedules_period" CHECK("period_rule" IN ('last-week', 'last-month')),
	CONSTRAINT "invoicing_export_schedules_day" CHECK(("cadence" = 'weekly' AND "on_day" BETWEEN 1 AND 7) OR ("cadence" = 'monthly' AND "on_day" BETWEEN 1 AND 28)),
	CONSTRAINT "invoicing_export_schedules_send_at" CHECK("send_at" GLOB '[0-2][0-9]:[0-5][0-9]'),
	CONSTRAINT "invoicing_export_schedules_send_to" CHECK(length("send_to") BETWEEN 3 AND 254)
);
--> statement-breakpoint
ALTER TABLE `budgets_claim_items` ADD `tax_code` text DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE `budgets_claim_items` ADD `tax_minor` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `invoicing_export_runs` ADD `schedule_id` text;--> statement-breakpoint
CREATE INDEX `invoicing_export_schedules_due` ON `invoicing_export_schedules` (`next_due_at`);--> statement-breakpoint
CREATE INDEX `invoicing_export_schedules_profile` ON `invoicing_export_schedules` (`profile_id`);
--> statement-breakpoint
DROP TRIGGER IF EXISTS `invoicing_export_runs_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `invoicing_export_runs_append_only_delete` BEFORE DELETE ON `invoicing_export_runs` BEGIN SELECT RAISE(ABORT, 'append-only: invoicing_export_runs'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `invoicing_export_runs_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `invoicing_export_runs_append_only_update` BEFORE UPDATE ON `invoicing_export_runs` WHEN NOT (NEW.`id` IS OLD.`id` AND NEW.`profile_id` IS OLD.`profile_id` AND NEW.`from_on` IS OLD.`from_on` AND NEW.`to_on` IS OLD.`to_on` AND NEW.`rows` IS OLD.`rows` AND NEW.`unmapped_rows` IS OLD.`unmapped_rows` AND NEW.`closed` IS OLD.`closed` AND NEW.`map_version` IS OLD.`map_version` AND NEW.`sha256` IS OLD.`sha256` AND NEW.`file_id` IS OLD.`file_id` AND NEW.`schedule_id` IS OLD.`schedule_id` AND NEW.`by` IS OLD.`by` AND NEW.`created_at` IS OLD.`created_at`) BEGIN SELECT RAISE(ABORT, 'append-only: invoicing_export_runs'); END;
--> statement-breakpoint
-- Written by hand (BC-45): Budgets, too, posts a claim's VAT to Finance's VAT on purchases.
DROP TRIGGER IF EXISTS `finance_entries_account_module`;
--> statement-breakpoint
CREATE TRIGGER `finance_entries_account_module` BEFORE INSERT ON `finance_entries` WHEN NOT EXISTS (SELECT 1 FROM `finance_postings` p JOIN `finance_accounts` a ON a.`id` = NEW.`account_id` WHERE p.`id` = NEW.`posting_id` AND (NEW.`for_module` IS NULL OR NEW.`for_module` = p.`source_module` OR p.`source_module` IN ('payments', 'invoicing', 'budgets')) AND (a.`module` = coalesce(NEW.`for_module`, p.`source_module`) OR (p.`source_module` = 'finance' AND p.`kind` IN ('correction', 'opening'))) AND (a.`active` = 1 OR p.`reverses_id` IS NOT NULL)) BEGIN SELECT RAISE(ABORT, 'finance: a module posts only to its own active accounts'); END;
