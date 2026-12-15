ALTER TABLE `bar_sale_lines` ADD `discount_reason_term` text REFERENCES core_terms(id);--> statement-breakpoint
ALTER TABLE `bar_sales` ADD `parked_at` integer;--> statement-breakpoint
ALTER TABLE `bar_sales` ADD `park_label_term` text REFERENCES core_terms(id);--> statement-breakpoint
ALTER TABLE `bar_sales` ADD `park_number` integer;