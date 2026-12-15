CREATE TABLE `fundraising_collections` (
	`id` text PRIMARY KEY,
	`collected_on` text NOT NULL,
	`performance_id` text,
	`space_id` text,
	`fund_id` text,
	`total_minor` integer NOT NULL,
	`over_limit_minor` integer DEFAULT 0 NOT NULL,
	`currency` text NOT NULL,
	`counted_by_id` text NOT NULL,
	`checked_by_id` text,
	`checked_at` integer,
	`banked_on` text,
	`donation_id` text,
	`beneficiary_name` text,
	`handed_over_on` text,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_fundraising_collections_fund_id_fundraising_funds_id_fk` FOREIGN KEY (`fund_id`) REFERENCES `fundraising_funds`(`id`),
	CONSTRAINT `fk_fundraising_collections_donation_id_fundraising_donations_id_fk` FOREIGN KEY (`donation_id`) REFERENCES `fundraising_donations`(`id`),
	CONSTRAINT "fundraising_collections_total" CHECK("total_minor" >= 0 AND "over_limit_minor" >= 0 AND "over_limit_minor" <= "total_minor"),
	CONSTRAINT "fundraising_collections_for" CHECK(("beneficiary_name" IS NULL) <> ("fund_id" IS NULL)),
	CONSTRAINT "fundraising_collections_beneficiary" CHECK("beneficiary_name" IS NULL OR length("beneficiary_name") BETWEEN 1 AND 120),
	CONSTRAINT "fundraising_collections_handed" CHECK("handed_over_on" IS NULL OR ("beneficiary_name" IS NOT NULL AND "checked_by_id" IS NOT NULL)),
	CONSTRAINT "fundraising_collections_banked" CHECK("banked_on" IS NULL OR "beneficiary_name" IS NULL),
	CONSTRAINT "fundraising_collections_counters" CHECK("checked_by_id" IS NULL OR "checked_by_id" <> "counted_by_id")
);
--> statement-breakpoint
CREATE TABLE `fundraising_grant_applications` (
	`id` text PRIMARY KEY,
	`title` text NOT NULL,
	`funder_company_id` text,
	`funder_name` text NOT NULL,
	`contact_name` text,
	`contact_email` text,
	`fund_id` text NOT NULL,
	`production_id` text,
	`lead_id` text NOT NULL,
	`state` text DEFAULT 'planned' NOT NULL,
	`deadline_at` integer,
	`asked_minor` integer,
	`awarded_minor` integer,
	`received_minor` integer DEFAULT 0 NOT NULL,
	`currency` text NOT NULL,
	`submitted_on` text,
	`decided_on` text,
	`conditions` text,
	`reason` text,
	`funder_told` integer DEFAULT false NOT NULL,
	`ended_on` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_fundraising_grant_applications_fund_id_fundraising_funds_id_fk` FOREIGN KEY (`fund_id`) REFERENCES `fundraising_funds`(`id`),
	CONSTRAINT "fundraising_grant_applications_state" CHECK("state" IN ('planned', 'drafting', 'submitted', 'awarded', 'declined', 'withdrawn', 'closed')),
	CONSTRAINT "fundraising_grant_applications_title" CHECK(length("title") BETWEEN 1 AND 120 AND length("funder_name") BETWEEN 1 AND 120),
	CONSTRAINT "fundraising_grant_applications_asked" CHECK("state" IN ('planned', 'drafting', 'withdrawn') OR ("asked_minor" IS NOT NULL AND "submitted_on" IS NOT NULL)),
	CONSTRAINT "fundraising_grant_applications_awarded" CHECK("state" NOT IN ('awarded', 'closed') OR ("awarded_minor" IS NOT NULL AND "decided_on" IS NOT NULL)),
	CONSTRAINT "fundraising_grant_applications_amounts" CHECK(coalesce("asked_minor", 0) >= 0 AND coalesce("awarded_minor", 0) >= 0 AND "received_minor" >= 0),
	CONSTRAINT "fundraising_grant_applications_conditions" CHECK("conditions" IS NULL OR length("conditions") <= 2000)
);
--> statement-breakpoint
CREATE TABLE `fundraising_grant_reports` (
	`id` text PRIMARY KEY,
	`application_id` text NOT NULL,
	`kind` text NOT NULL,
	`due_on` text NOT NULL,
	`state` text DEFAULT 'due' NOT NULL,
	`sent_on` text,
	`sent_by_id` text,
	`note` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_fundraising_grant_reports_application_id_fundraising_grant_applications_id_fk` FOREIGN KEY (`application_id`) REFERENCES `fundraising_grant_applications`(`id`),
	CONSTRAINT "fundraising_grant_reports_kind" CHECK("kind" IN ('interim', 'final', 'financial', 'other')),
	CONSTRAINT "fundraising_grant_reports_state" CHECK("state" IN ('due', 'sent', 'waived')),
	CONSTRAINT "fundraising_grant_reports_sent" CHECK("state" <> 'sent' OR "sent_on" IS NOT NULL),
	CONSTRAINT "fundraising_grant_reports_note" CHECK("note" IS NULL OR length("note") <= 500)
);
--> statement-breakpoint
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
CREATE INDEX `fundraising_collections_collected` ON `fundraising_collections` (`collected_on`);--> statement-breakpoint
CREATE INDEX `fundraising_grant_applications_state` ON `fundraising_grant_applications` (`state`);--> statement-breakpoint
CREATE INDEX `fundraising_grant_applications_production` ON `fundraising_grant_applications` (`production_id`);--> statement-breakpoint
CREATE INDEX `fundraising_grant_applications_email` ON `fundraising_grant_applications` (`contact_email`);--> statement-breakpoint
CREATE INDEX `fundraising_grant_reports_application` ON `fundraising_grant_reports` (`application_id`);--> statement-breakpoint
CREATE INDEX `fundraising_grant_reports_due` ON `fundraising_grant_reports` (`state`,`due_on`);--> statement-breakpoint
CREATE INDEX `fundraising_sponsorship_benefits_sponsorship` ON `fundraising_sponsorship_benefits` (`sponsorship_id`);--> statement-breakpoint
CREATE INDEX `fundraising_sponsorships_state` ON `fundraising_sponsorships` (`state`,`ends_on`);--> statement-breakpoint
CREATE INDEX `fundraising_sponsorships_production` ON `fundraising_sponsorships` (`production_id`);--> statement-breakpoint
CREATE INDEX `fundraising_sponsorships_email` ON `fundraising_sponsorships` (`contact_email`);--> statement-breakpoint
CREATE UNIQUE INDEX `fundraising_sponsorships_renewal` ON `fundraising_sponsorships` (`renewal_of_id`) WHERE renewal_of_id IS NOT NULL AND state <> 'withdrawn';