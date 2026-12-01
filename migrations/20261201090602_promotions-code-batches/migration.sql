ALTER TABLE `promotions_codes` ADD `batch_id` text;--> statement-breakpoint
CREATE INDEX `promotions_codes_batch` ON `promotions_codes` (`batch_id`);