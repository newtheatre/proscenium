CREATE TABLE `budgets_awards` (
	`id` text PRIMARY KEY,
	`production_id` text NOT NULL,
	`company_id` text NOT NULL,
	`line_id` text NOT NULL,
	`title` text NOT NULL,
	`amount_minor` integer NOT NULL,
	`paid_as` text NOT NULL,
	`conditions` text,
	`state` text DEFAULT 'draft' NOT NULL,
	`respond_by` text,
	`claim_by` text,
	`note` text,
	`offered_by` text,
	`responded_by` text,
	`offered_at` integer,
	`responded_at` integer,
	`closed_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_budgets_awards_production_id_core_productions_id_fk` FOREIGN KEY (`production_id`) REFERENCES `core_productions`(`id`),
	CONSTRAINT `fk_budgets_awards_line_id_budgets_lines_id_fk` FOREIGN KEY (`line_id`) REFERENCES `budgets_lines`(`id`),
	CONSTRAINT "budgets_awards_amount" CHECK("amount_minor" > 0),
	CONSTRAINT "budgets_awards_title" CHECK(length("title") BETWEEN 1 AND 80),
	CONSTRAINT "budgets_awards_conditions" CHECK("conditions" IS NULL OR length("conditions") <= 2000),
	CONSTRAINT "budgets_awards_note" CHECK("note" IS NULL OR length("note") <= 500),
	CONSTRAINT "budgets_awards_state" CHECK("state" IN ('draft', 'offered', 'accepted', 'declined', 'withdrawn', 'closed')),
	CONSTRAINT "budgets_awards_paid_as" CHECK("paid_as" IN ('receipts', 'lump-sum')),
	CONSTRAINT "budgets_awards_withdrawn" CHECK("state" <> 'withdrawn' OR "note" IS NOT NULL)
);
--> statement-breakpoint
CREATE INDEX `budgets_awards_line` ON `budgets_awards` (`line_id`,`state`);--> statement-breakpoint
CREATE INDEX `budgets_awards_production` ON `budgets_awards` (`production_id`,`state`);--> statement-breakpoint
CREATE INDEX `budgets_awards_company` ON `budgets_awards` (`company_id`,`state`);