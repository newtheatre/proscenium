CREATE TABLE `productions_positions` (
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`department_term_id` text NOT NULL,
	`lead` integer DEFAULT false NOT NULL,
	`credit_role` text,
	`credit_section_term_id` text,
	`per_character` integer DEFAULT false NOT NULL,
	`requirements` text DEFAULT '[]' NOT NULL,
	`sort` integer DEFAULT 0 NOT NULL,
	`seed_key` text,
	`archived_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_productions_positions_department_term_id_core_terms_id_fk` FOREIGN KEY (`department_term_id`) REFERENCES `core_terms`(`id`),
	CONSTRAINT `fk_productions_positions_credit_section_term_id_core_terms_id_fk` FOREIGN KEY (`credit_section_term_id`) REFERENCES `core_terms`(`id`),
	CONSTRAINT "productions_positions_name_length" CHECK(length("name") BETWEEN 1 AND 60),
	CONSTRAINT "productions_positions_credit_role" CHECK("credit_role" IS NULL OR length("credit_role") BETWEEN 1 AND 120),
	CONSTRAINT "productions_positions_requirements" CHECK(json_array_length("requirements") <= 5)
);
--> statement-breakpoint
CREATE TABLE `productions_team_members` (
	`id` text PRIMARY KEY,
	`production_id` text NOT NULL,
	`account_id` text NOT NULL,
	`position_id` text NOT NULL,
	`character_name` text,
	`joined_on` text NOT NULL,
	`left_on` text,
	`credit_id` text,
	`share_contact` integer DEFAULT false NOT NULL,
	`added_by` text,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_productions_team_members_production_id_core_productions_id_fk` FOREIGN KEY (`production_id`) REFERENCES `core_productions`(`id`),
	CONSTRAINT `fk_productions_team_members_position_id_productions_positions_id_fk` FOREIGN KEY (`position_id`) REFERENCES `productions_positions`(`id`),
	CONSTRAINT "productions_team_members_character" CHECK("character_name" IS NULL OR length("character_name") BETWEEN 1 AND 120),
	CONSTRAINT "productions_team_members_left" CHECK("left_on" IS NULL OR "left_on" >= "joined_on")
);
--> statement-breakpoint
CREATE UNIQUE INDEX `productions_positions_name` ON `productions_positions` (`name`) WHERE archived_at IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `productions_positions_seed` ON `productions_positions` (`seed_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `productions_team_members_current` ON `productions_team_members` (`production_id`,`account_id`,`position_id`) WHERE left_on IS NULL;--> statement-breakpoint
CREATE INDEX `productions_team_members_account` ON `productions_team_members` (`account_id`,`left_on`);--> statement-breakpoint
CREATE INDEX `productions_team_members_production` ON `productions_team_members` (`production_id`);