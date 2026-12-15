ALTER TABLE `promotions_redemptions` ADD `account_id` text;--> statement-breakpoint
CREATE INDEX `promotions_redemptions_account` ON `promotions_redemptions` (`promotion_id`,`account_id`,`state`);