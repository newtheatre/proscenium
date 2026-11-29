CREATE TABLE `fundraising_claim_lines` (
	`claim_id` text NOT NULL,
	`donation_id` text NOT NULL,
	`kind` text NOT NULL,
	`amount_minor` integer NOT NULL,
	`tax_minor` integer NOT NULL,
	`aggregate` integer,
	`declaration_id` text NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_fundraising_claim_lines_claim_id_fundraising_claims_id_fk` FOREIGN KEY (`claim_id`) REFERENCES `fundraising_claims`(`id`),
	CONSTRAINT `fk_fundraising_claim_lines_donation_id_fundraising_donations_id_fk` FOREIGN KEY (`donation_id`) REFERENCES `fundraising_donations`(`id`),
	CONSTRAINT `fk_fundraising_claim_lines_declaration_id_fundraising_declarations_id_fk` FOREIGN KEY (`declaration_id`) REFERENCES `fundraising_declarations`(`id`),
	CONSTRAINT "fundraising_claim_lines_kind" CHECK("kind" IN ('claim', 'adjustment')),
	CONSTRAINT "fundraising_claim_lines_sign" CHECK(("kind" = 'claim' AND "amount_minor" > 0 AND "tax_minor" >= 0) OR ("kind" = 'adjustment' AND "amount_minor" < 0 AND "tax_minor" <= 0))
);
--> statement-breakpoint
CREATE TABLE `fundraising_claims` (
	`id` text PRIMARY KEY,
	`number` integer NOT NULL,
	`state` text DEFAULT 'draft' NOT NULL,
	`up_to` text NOT NULL,
	`rate_percent` integer NOT NULL,
	`line_count` integer DEFAULT 0 NOT NULL,
	`donations_minor` integer DEFAULT 0 NOT NULL,
	`claimed_minor` integer DEFAULT 0 NOT NULL,
	`currency` text NOT NULL,
	`ready_by` text,
	`hmrc_reference` text,
	`submitted_on` text,
	`submitted_by` text,
	`paid_on` text,
	`paid_minor` integer,
	`note` text,
	`created_by` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "fundraising_claims_state" CHECK("state" IN ('draft', 'ready', 'submitted', 'paid', 'cancelled')),
	CONSTRAINT "fundraising_claims_lines" CHECK("line_count" BETWEEN 0 AND 1000),
	CONSTRAINT "fundraising_claims_submitted" CHECK("state" NOT IN ('submitted', 'paid') OR ("hmrc_reference" IS NOT NULL AND "submitted_on" IS NOT NULL)),
	CONSTRAINT "fundraising_claims_paid" CHECK("state" <> 'paid' OR ("paid_on" IS NOT NULL AND "paid_minor" IS NOT NULL)),
	CONSTRAINT "fundraising_claims_note" CHECK("note" IS NULL OR length("note") <= 500)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `fundraising_claim_lines_once` ON `fundraising_claim_lines` (`donation_id`,`kind`);--> statement-breakpoint
CREATE INDEX `fundraising_claim_lines_claim` ON `fundraising_claim_lines` (`claim_id`,`kind`);--> statement-breakpoint
CREATE UNIQUE INDEX `fundraising_claims_number` ON `fundraising_claims` (`number`);--> statement-breakpoint
CREATE UNIQUE INDEX `fundraising_claims_one_open` ON `fundraising_claims` ((1)) WHERE state IN ('draft', 'ready');