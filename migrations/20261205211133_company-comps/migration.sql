CREATE TABLE `companies_comp_arrangements` (
	`id` text PRIMARY KEY,
	`company_id` text NOT NULL,
	`reason_term_id` text NOT NULL,
	`places_per_production` integer NOT NULL,
	`needs_approval` integer DEFAULT false NOT NULL,
	`ends_on` text,
	`note` text,
	`created_by` text,
	`ended_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_companies_comp_arrangements_company_id_companies_companies_id_fk` FOREIGN KEY (`company_id`) REFERENCES `companies_companies`(`id`),
	CONSTRAINT "companies_comp_arrangements_places" CHECK("places_per_production" >= 0),
	CONSTRAINT "companies_comp_arrangements_ends_on" CHECK("ends_on" IS NULL OR "ends_on" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
	CONSTRAINT "companies_comp_arrangements_note" CHECK("note" IS NULL OR length("note") <= 600)
);
--> statement-breakpoint
ALTER TABLE `box_office_comp_requests` ADD `company_ref` text;--> statement-breakpoint
ALTER TABLE `box_office_comp_requests` ADD `company_name` text;--> statement-breakpoint
ALTER TABLE `box_office_comp_requests` ADD `company_allowance` integer;--> statement-breakpoint
CREATE INDEX `box_office_comp_requests_company` ON `box_office_comp_requests` (`company_ref`,`performance_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `companies_comp_arrangements_company` ON `companies_comp_arrangements` (`company_id`);