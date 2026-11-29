ALTER TABLE `fundraising_claims` ADD `sds_tax_year` text;--> statement-breakpoint
ALTER TABLE `fundraising_claims` ADD `sds_eligible_minor` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `fundraising_claims` ADD `sds_buildings` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `fundraising_claims` ADD `sds_cap_minor` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `fundraising_claims` ADD `sds_matching_minor` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `fundraising_claims` ADD `sds_earlier_minor` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `fundraising_claims` ADD `sds_deducted_minor` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `fundraising_claims` ADD `sds_total_minor` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `fundraising_claims` ADD `sds_topup_minor` integer DEFAULT 0 NOT NULL;