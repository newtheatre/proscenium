CREATE TABLE `companies_merges` (
	`id` text PRIMARY KEY,
	`survivor_id` text NOT NULL,
	`merged_id` text NOT NULL,
	`moved` text NOT NULL,
	`merged_by` text,
	`undone_at` integer,
	`undone_by` text,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_companies_merges_survivor_id_companies_companies_id_fk` FOREIGN KEY (`survivor_id`) REFERENCES `companies_companies`(`id`),
	CONSTRAINT `fk_companies_merges_merged_id_companies_companies_id_fk` FOREIGN KEY (`merged_id`) REFERENCES `companies_companies`(`id`),
	CONSTRAINT "companies_merges_two" CHECK("survivor_id" <> "merged_id")
);
--> statement-breakpoint
ALTER TABLE `companies_settlement_lines` ADD `rate_bp` integer;--> statement-breakpoint
ALTER TABLE `companies_settlement_lines` ADD `of_minor` integer;--> statement-breakpoint
ALTER TABLE `companies_settlements` ADD `answered_at` integer;--> statement-breakpoint
CREATE INDEX `companies_merges_merged` ON `companies_merges` (`merged_id`);
--> statement-breakpoint
DROP TRIGGER IF EXISTS `companies_settlements_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `companies_settlements_append_only_delete` BEFORE DELETE ON `companies_settlements` BEGIN SELECT RAISE(ABORT, 'append-only: companies_settlements'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `companies_settlements_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `companies_settlements_append_only_update` BEFORE UPDATE ON `companies_settlements` WHEN NOT (NEW.`id` IS OLD.`id` AND NEW.`engagement_id` IS OLD.`engagement_id` AND NEW.`version` IS OLD.`version` AND NEW.`supersedes_id` IS OLD.`supersedes_id` AND NEW.`agreement_id` IS OLD.`agreement_id` AND NEW.`statement_as_of` IS OLD.`statement_as_of` AND NEW.`gross_minor` IS OLD.`gross_minor` AND NEW.`fees_minor` IS OLD.`fees_minor` AND NEW.`refunds_minor` IS OLD.`refunds_minor` AND NEW.`basis_minor` IS OLD.`basis_minor` AND NEW.`balance_minor` IS OLD.`balance_minor` AND NEW.`currency` IS OLD.`currency` AND NEW.`prepared_by` IS OLD.`prepared_by` AND NEW.`created_at` IS OLD.`created_at`) BEGIN SELECT RAISE(ABORT, 'append-only: companies_settlements'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `companies_settlement_lines_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `companies_settlement_lines_append_only_delete` BEFORE DELETE ON `companies_settlement_lines` BEGIN SELECT RAISE(ABORT, 'append-only: companies_settlement_lines'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `companies_settlement_lines_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `companies_settlement_lines_append_only_update` BEFORE UPDATE ON `companies_settlement_lines` WHEN NOT (NEW.`id` IS OLD.`id` AND NEW.`settlement_id` IS OLD.`settlement_id` AND NEW.`kind` IS OLD.`kind` AND NEW.`label` IS OLD.`label` AND NEW.`amount_minor` IS OLD.`amount_minor` AND NEW.`source_ref` IS OLD.`source_ref` AND NEW.`rate_bp` IS OLD.`rate_bp` AND NEW.`of_minor` IS OLD.`of_minor` AND NEW.`posts` IS OLD.`posts` AND NEW.`sort` IS OLD.`sort` AND NEW.`created_at` IS OLD.`created_at` AND NEW.`updated_at` IS OLD.`updated_at`) BEGIN SELECT RAISE(ABORT, 'append-only: companies_settlement_lines'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `companies_merges_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `companies_merges_append_only_delete` BEFORE DELETE ON `companies_merges` BEGIN SELECT RAISE(ABORT, 'append-only: companies_merges'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `companies_merges_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `companies_merges_append_only_update` BEFORE UPDATE ON `companies_merges` WHEN NOT (NEW.`id` IS OLD.`id` AND NEW.`survivor_id` IS OLD.`survivor_id` AND NEW.`merged_id` IS OLD.`merged_id` AND NEW.`moved` IS OLD.`moved` AND NEW.`merged_by` IS OLD.`merged_by` AND NEW.`created_at` IS OLD.`created_at`) BEGIN SELECT RAISE(ABORT, 'append-only: companies_merges'); END;
