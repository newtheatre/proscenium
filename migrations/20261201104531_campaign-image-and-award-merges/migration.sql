CREATE TABLE `budgets_company_moves` (
	`merge_id` text NOT NULL,
	`award_id` text NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `budgets_company_moves_pk` PRIMARY KEY(`merge_id`, `award_id`)
);
--> statement-breakpoint
ALTER TABLE `fundraising_campaigns` ADD `image_file_id` text REFERENCES core_files(id);