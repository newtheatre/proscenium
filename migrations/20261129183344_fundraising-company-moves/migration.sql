CREATE TABLE `fundraising_company_moves` (
	`merge_id` text NOT NULL,
	`kind` text NOT NULL,
	`row_id` text NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `fundraising_company_moves_pk` PRIMARY KEY(`merge_id`, `kind`, `row_id`)
);
