CREATE TABLE `fundraising_sponsorship_benefits` (
	`id` text PRIMARY KEY,
	`sponsorship_id` text NOT NULL,
	`kind_term_id` text NOT NULL,
	`detail` text,
	`quantity` integer DEFAULT 1 NOT NULL,
	`due_on` text,
	`delivered_at` integer,
	`delivered_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_fundraising_sponsorship_benefits_sponsorship_id_fundraising_sponsorships_id_fk` FOREIGN KEY (`sponsorship_id`) REFERENCES `fundraising_sponsorships`(`id`),
	CONSTRAINT `fk_fundraising_sponsorship_benefits_kind_term_id_core_terms_id_fk` FOREIGN KEY (`kind_term_id`) REFERENCES `core_terms`(`id`),
	CONSTRAINT "fundraising_sponsorship_benefits_quantity" CHECK("quantity" > 0),
	CONSTRAINT "fundraising_sponsorship_benefits_detail" CHECK("detail" IS NULL OR length("detail") <= 200)
);
--> statement-breakpoint
CREATE TABLE `fundraising_sponsorships` (
	`id` text PRIMARY KEY,
	`company_id` text,
	`sponsor_name` text NOT NULL,
	`contact_name` text,
	`contact_email` text,
	`level_term_id` text,
	`covers` text NOT NULL,
	`season_id` text,
	`production_id` text,
	`amount_minor` integer NOT NULL,
	`in_kind` text,
	`currency` text NOT NULL,
	`starts_on` text NOT NULL,
	`ends_on` text NOT NULL,
	`state` text DEFAULT 'proposed' NOT NULL,
	`renewal_of_id` text,
	`invoice_id` text,
	`received_minor` integer DEFAULT 0 NOT NULL,
	`acknowledge` integer DEFAULT true NOT NULL,
	`logo_file_id` text,
	`link` text,
	`looked_after_by` text,
	`note` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_fundraising_sponsorships_level_term_id_core_terms_id_fk` FOREIGN KEY (`level_term_id`) REFERENCES `core_terms`(`id`),
	CONSTRAINT `fk_fundraising_sponsorships_renewal_of_id_fundraising_sponsorships_id_fk` FOREIGN KEY (`renewal_of_id`) REFERENCES `fundraising_sponsorships`(`id`),
	CONSTRAINT `fk_fundraising_sponsorships_logo_file_id_core_files_id_fk` FOREIGN KEY (`logo_file_id`) REFERENCES `core_files`(`id`),
	CONSTRAINT "fundraising_sponsorships_state" CHECK("state" IN ('proposed', 'agreed', 'active', 'ended', 'lapsed', 'withdrawn')),
	CONSTRAINT "fundraising_sponsorships_covers" CHECK("covers" IN ('theatre', 'season', 'production')),
	CONSTRAINT "fundraising_sponsorships_season" CHECK("covers" <> 'season' OR "season_id" IS NOT NULL),
	CONSTRAINT "fundraising_sponsorships_production_set" CHECK("covers" <> 'production' OR "production_id" IS NOT NULL),
	CONSTRAINT "fundraising_sponsorships_amount" CHECK("amount_minor" >= 0 AND "received_minor" >= 0),
	CONSTRAINT "fundraising_sponsorships_term" CHECK("ends_on" > "starts_on"),
	CONSTRAINT "fundraising_sponsorships_name" CHECK(length("sponsor_name") BETWEEN 1 AND 120),
	CONSTRAINT "fundraising_sponsorships_link" CHECK("link" IS NULL OR "link" LIKE 'https://%')
);
--> statement-breakpoint
CREATE INDEX `fundraising_sponsorship_benefits_sponsorship` ON `fundraising_sponsorship_benefits` (`sponsorship_id`);--> statement-breakpoint
CREATE INDEX `fundraising_sponsorships_state` ON `fundraising_sponsorships` (`state`,`ends_on`);--> statement-breakpoint
CREATE INDEX `fundraising_sponsorships_production` ON `fundraising_sponsorships` (`production_id`);--> statement-breakpoint
CREATE INDEX `fundraising_sponsorships_email` ON `fundraising_sponsorships` (`contact_email`);--> statement-breakpoint
CREATE UNIQUE INDEX `fundraising_sponsorships_renewal` ON `fundraising_sponsorships` (`renewal_of_id`) WHERE renewal_of_id IS NOT NULL AND state <> 'withdrawn';