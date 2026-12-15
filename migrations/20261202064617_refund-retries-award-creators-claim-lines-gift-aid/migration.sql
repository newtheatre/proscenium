ALTER TABLE `budgets_awards` ADD `created_by` text;--> statement-breakpoint
ALTER TABLE `fundraising_donations` ADD `gift_aid_declaring` text;--> statement-breakpoint
ALTER TABLE `payments_refunds` ADD `retry_of` text REFERENCES payments_refunds(id);--> statement-breakpoint
ALTER TABLE `payments_refunds` ADD `paid_by` text;--> statement-breakpoint
DROP INDEX IF EXISTS `fundraising_claim_lines_once`;--> statement-breakpoint
CREATE UNIQUE INDEX `fundraising_claim_lines_claimed_once` ON `fundraising_claim_lines` (`donation_id`) WHERE kind = 'claim';--> statement-breakpoint
CREATE UNIQUE INDEX `fundraising_claim_lines_once_per_claim` ON `fundraising_claim_lines` (`claim_id`,`donation_id`,`kind`);--> statement-breakpoint
CREATE UNIQUE INDEX `payments_refunds_retried_once` ON `payments_refunds` (`retry_of`) WHERE retry_of IS NOT NULL;