CREATE TABLE `reports_pins` (
	`id` text PRIMARY KEY,
	`definition_id` text,
	`report_key` text,
	`post_id` text NOT NULL,
	`sort` integer DEFAULT 0 NOT NULL,
	`pinned_by` text NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_reports_pins_definition_id_reports_definitions_id_fk` FOREIGN KEY (`definition_id`) REFERENCES `reports_definitions`(`id`),
	CONSTRAINT "reports_pins_one_report" CHECK(("definition_id" IS NULL) <> ("report_key" IS NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `reports_pins_saved` ON `reports_pins` (`post_id`,`definition_id`) WHERE definition_id IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `reports_pins_ready_made` ON `reports_pins` (`post_id`,`report_key`) WHERE report_key IS NOT NULL;--> statement-breakpoint
CREATE INDEX `reports_pins_definition` ON `reports_pins` (`definition_id`);