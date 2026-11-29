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
CREATE INDEX `fundraising_grant_applications_state` ON `fundraising_grant_applications` (`state`);--> statement-breakpoint
CREATE INDEX `fundraising_grant_applications_production` ON `fundraising_grant_applications` (`production_id`);--> statement-breakpoint
CREATE INDEX `fundraising_grant_applications_email` ON `fundraising_grant_applications` (`contact_email`);--> statement-breakpoint
CREATE INDEX `fundraising_grant_reports_application` ON `fundraising_grant_reports` (`application_id`);--> statement-breakpoint
CREATE INDEX `fundraising_grant_reports_due` ON `fundraising_grant_reports` (`state`,`due_on`);