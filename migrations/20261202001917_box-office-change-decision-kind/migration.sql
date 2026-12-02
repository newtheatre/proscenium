ALTER TABLE `box_office_performance_sales` ADD `change_decision_kind` text;--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_box_office_performance_sales` (
	`id` text PRIMARY KEY,
	`performance_id` text NOT NULL,
	`seating` text DEFAULT 'general' NOT NULL,
	`plan_id` text,
	`layout_id` text,
	`wheelchair_spaces` integer,
	`seats_per_space` integer,
	`layout_own` integer DEFAULT false NOT NULL,
	`seats_band_id` text,
	`kept_released_at` integer,
	`kept_released_by` text,
	`state` text DEFAULT 'draft' NOT NULL,
	`on_sale_at` integer,
	`off_sale_at` integer,
	`max_per_order` integer,
	`hold_minutes` integer,
	`release_minutes` integer,
	`payment_timing` text,
	`change_decision` text,
	`change_decision_kind` text,
	`change_decided_by` text,
	`change_decided_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "box_office_performance_sales_seating" CHECK("seating" IN ('general', 'allocated')),
	CONSTRAINT "box_office_performance_sales_plan" CHECK("seating" = 'general' OR "plan_id" IS NOT NULL),
	CONSTRAINT "box_office_performance_sales_state" CHECK("state" IN ('draft', 'on_sale', 'paused', 'closed')),
	CONSTRAINT "box_office_performance_sales_cap" CHECK("max_per_order" IS NULL OR "max_per_order" > 0),
	CONSTRAINT "box_office_performance_sales_hold" CHECK("hold_minutes" IS NULL OR "hold_minutes" > 0),
	CONSTRAINT "box_office_performance_sales_timing" CHECK("payment_timing" IS NULL OR "payment_timing" IN ('pay-now', 'reserve', 'buyer-chooses')),
	CONSTRAINT "box_office_performance_sales_decision" CHECK("change_decision" IS NULL OR "change_decision" IN ('refund_all', 'offer_exchange', 'keep')),
	CONSTRAINT "box_office_performance_sales_decision_kind" CHECK("change_decision_kind" IS NULL OR "change_decision_kind" IN ('cancel', 'reschedule', 'move'))
);
--> statement-breakpoint
INSERT INTO `__new_box_office_performance_sales`(`id`, `performance_id`, `seating`, `plan_id`, `layout_id`, `wheelchair_spaces`, `seats_per_space`, `layout_own`, `seats_band_id`, `kept_released_at`, `kept_released_by`, `state`, `on_sale_at`, `off_sale_at`, `max_per_order`, `hold_minutes`, `release_minutes`, `payment_timing`, `change_decision`, `change_decided_by`, `change_decided_at`, `created_at`, `updated_at`) SELECT `id`, `performance_id`, `seating`, `plan_id`, `layout_id`, `wheelchair_spaces`, `seats_per_space`, `layout_own`, `seats_band_id`, `kept_released_at`, `kept_released_by`, `state`, `on_sale_at`, `off_sale_at`, `max_per_order`, `hold_minutes`, `release_minutes`, `payment_timing`, `change_decision`, `change_decided_by`, `change_decided_at`, `created_at`, `updated_at` FROM `box_office_performance_sales`;--> statement-breakpoint
DROP TABLE `box_office_performance_sales`;--> statement-breakpoint
ALTER TABLE `__new_box_office_performance_sales` RENAME TO `box_office_performance_sales`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `box_office_performance_sales_performance` ON `box_office_performance_sales` (`performance_id`);--> statement-breakpoint
CREATE INDEX `box_office_performance_sales_due` ON `box_office_performance_sales` (`state`,`on_sale_at`);