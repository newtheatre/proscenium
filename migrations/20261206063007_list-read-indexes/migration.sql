CREATE INDEX `bar_sales_created` ON `bar_sales` (`created_at`);--> statement-breakpoint
CREATE INDEX `box_office_passes_price` ON `box_office_passes` (`pass_price_id`);--> statement-breakpoint
CREATE INDEX `box_office_prices_band` ON `box_office_prices` (`band_id`,`ticket_type_id`,`effective_from`);