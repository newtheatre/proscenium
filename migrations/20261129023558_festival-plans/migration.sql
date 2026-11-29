CREATE TABLE `festival_plan_entries` (
	`account_id` text NOT NULL,
	`performance_id` text NOT NULL,
	`festival_id` text NOT NULL,
	`came_from` text DEFAULT 'star' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `festival_plan_entries_pk` PRIMARY KEY(`account_id`, `performance_id`),
	CONSTRAINT `fk_festival_plan_entries_festival_id_festival_festivals_id_fk` FOREIGN KEY (`festival_id`) REFERENCES `festival_festivals`(`id`),
	CONSTRAINT "festival_plan_entries_came_from" CHECK("came_from" IN ('star', 'device'))
);
--> statement-breakpoint
CREATE INDEX `festival_plan_entries_festival` ON `festival_plan_entries` (`festival_id`,`account_id`);--> statement-breakpoint
CREATE INDEX `festival_plan_entries_performance` ON `festival_plan_entries` (`performance_id`);