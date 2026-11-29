CREATE TABLE `festival_columns` (
	`festival_id` text NOT NULL,
	`space_id` text NOT NULL,
	`short_label` text,
	`colour` text,
	`sort` integer NOT NULL,
	`shown` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `festival_columns_pk` PRIMARY KEY(`festival_id`, `space_id`),
	CONSTRAINT `fk_festival_columns_festival_id_festival_festivals_id_fk` FOREIGN KEY (`festival_id`) REFERENCES `festival_festivals`(`id`),
	CONSTRAINT `fk_festival_columns_space_id_core_spaces_id_fk` FOREIGN KEY (`space_id`) REFERENCES `core_spaces`(`id`),
	CONSTRAINT "festival_columns_label" CHECK(("short_label" IS NULL OR length("short_label") BETWEEN 1 AND 20)),
	CONSTRAINT "festival_columns_colour" CHECK("colour" IS NULL OR "colour" GLOB '#[0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]')
);
--> statement-breakpoint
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
CREATE TABLE `festival_days` (
	`festival_id` text NOT NULL,
	`operating_day` text NOT NULL,
	`label` text,
	`grid_from` integer,
	`grid_until` integer,
	`note` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `festival_days_pk` PRIMARY KEY(`festival_id`, `operating_day`),
	CONSTRAINT `fk_festival_days_festival_id_festival_festivals_id_fk` FOREIGN KEY (`festival_id`) REFERENCES `festival_festivals`(`id`),
	CONSTRAINT "festival_days_label" CHECK(("label" IS NULL OR length("label") BETWEEN 1 AND 40)),
	CONSTRAINT "festival_days_note" CHECK(("note" IS NULL OR length("note") BETWEEN 1 AND 200)),
	CONSTRAINT "festival_days_grid" CHECK(("grid_from" IS NULL OR "grid_from" BETWEEN 0 AND 1439)
      AND ("grid_until" IS NULL OR "grid_until" BETWEEN 1 AND 1680)
      AND ("grid_from" IS NULL OR "grid_until" IS NULL OR "grid_until" > "grid_from"))
);
--> statement-breakpoint
CREATE TABLE `festival_festivals` (
	`id` text PRIMARY KEY,
	`season_id` text NOT NULL,
	`state` text DEFAULT 'draft' NOT NULL,
	`opens` text DEFAULT 'with-plan' NOT NULL,
	`opens_at` integer,
	`announced_at` integer,
	`word_event` text,
	`word_events` text,
	`word_festival` text,
	`info` text,
	`travel_minutes` integer,
	`created_by` text,
	`archived_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_festival_festivals_season_id_core_seasons_id_fk` FOREIGN KEY (`season_id`) REFERENCES `core_seasons`(`id`),
	CONSTRAINT "festival_festivals_state" CHECK("state" IN ('draft', 'announced', 'archived')),
	CONSTRAINT "festival_festivals_opens" CHECK("opens" IN ('manual', 'with-plan', 'at-time')),
	CONSTRAINT "festival_festivals_opens_at" CHECK("opens" <> 'at-time' OR "opens_at" IS NOT NULL),
	CONSTRAINT "festival_festivals_words" CHECK(("word_event" IS NULL OR length("word_event") BETWEEN 1 AND 30) AND ("word_events" IS NULL OR length("word_events") BETWEEN 1 AND 30) AND ("word_festival" IS NULL OR length("word_festival") BETWEEN 1 AND 30)),
	CONSTRAINT "festival_festivals_info" CHECK(("info" IS NULL OR length("info") BETWEEN 1 AND 5000)),
	CONSTRAINT "festival_festivals_travel" CHECK("travel_minutes" IS NULL OR "travel_minutes" BETWEEN 0 AND 60)
);
--> statement-breakpoint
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
CREATE INDEX `festival_day_notes_sheet` ON `festival_day_notes` (`festival_id`,`space_id`,`operating_day`,`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `festival_festivals_season` ON `festival_festivals` (`season_id`);--> statement-breakpoint
CREATE INDEX `festival_plan_entries_festival` ON `festival_plan_entries` (`festival_id`,`account_id`);--> statement-breakpoint
CREATE INDEX `festival_plan_entries_performance` ON `festival_plan_entries` (`performance_id`);