ALTER TABLE `membership_fees_charges` ADD `discount_minor` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `membership_fees_charges` ADD `promo_redemption_id` text;