CREATE TABLE `festival_day_notes` (
	`id` text PRIMARY KEY,
	`festival_id` text NOT NULL,
	`space_id` text NOT NULL,
	`operating_day` text NOT NULL,
	`body` text NOT NULL,
	`author_id` text NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_festival_day_notes_festival_id_festival_festivals_id_fk` FOREIGN KEY (`festival_id`) REFERENCES `festival_festivals`(`id`),
	CONSTRAINT `fk_festival_day_notes_space_id_core_spaces_id_fk` FOREIGN KEY (`space_id`) REFERENCES `core_spaces`(`id`),
	CONSTRAINT "festival_day_notes_body" CHECK(length("body") BETWEEN 1 AND 2000)
);
--> statement-breakpoint
CREATE INDEX `festival_day_notes_sheet` ON `festival_day_notes` (`festival_id`,`space_id`,`operating_day`,`created_at`);