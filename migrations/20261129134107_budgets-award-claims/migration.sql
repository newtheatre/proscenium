ALTER TABLE `budgets_awards` ADD `claimed_minor` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `budgets_claims` ADD `award_id` text REFERENCES budgets_awards(id);--> statement-breakpoint
CREATE INDEX `budgets_claims_award` ON `budgets_claims` (`award_id`);