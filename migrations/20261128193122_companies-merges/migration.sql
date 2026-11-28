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
CREATE INDEX `companies_merges_merged` ON `companies_merges` (`merged_id`);
--> statement-breakpoint
DROP TRIGGER IF EXISTS `companies_merges_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `companies_merges_append_only_delete` BEFORE DELETE ON `companies_merges` BEGIN SELECT RAISE(ABORT, 'append-only: companies_merges'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `companies_merges_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `companies_merges_append_only_update` BEFORE UPDATE ON `companies_merges` WHEN NOT (NEW.`id` IS OLD.`id` AND NEW.`survivor_id` IS OLD.`survivor_id` AND NEW.`merged_id` IS OLD.`merged_id` AND NEW.`moved` IS OLD.`moved` AND NEW.`merged_by` IS OLD.`merged_by` AND NEW.`created_at` IS OLD.`created_at`) BEGIN SELECT RAISE(ABORT, 'append-only: companies_merges'); END;
