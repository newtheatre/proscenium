CREATE TABLE `productions_tasks` (
	`id` text PRIMARY KEY,
	`production_id` text NOT NULL,
	`template_item_id` text,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`detail` text,
	`department_term_id` text,
	`owner_position_id` text,
	`owner_account_id` text,
	`due_on` text,
	`due_pinned` integer DEFAULT false NOT NULL,
	`state` text DEFAULT 'open' NOT NULL,
	`closes_when` text,
	`closed_by_rule` integer DEFAULT false NOT NULL,
	`rule_source_id` text,
	`done_at` integer,
	`done_by` text,
	`not_needed_reason` text,
	`sort` integer DEFAULT 0 NOT NULL,
	`created_by` text,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_productions_tasks_production_id_core_productions_id_fk` FOREIGN KEY (`production_id`) REFERENCES `core_productions`(`id`),
	CONSTRAINT `fk_productions_tasks_template_item_id_productions_template_items_id_fk` FOREIGN KEY (`template_item_id`) REFERENCES `productions_template_items`(`id`),
	CONSTRAINT `fk_productions_tasks_department_term_id_core_terms_id_fk` FOREIGN KEY (`department_term_id`) REFERENCES `core_terms`(`id`),
	CONSTRAINT `fk_productions_tasks_owner_position_id_productions_positions_id_fk` FOREIGN KEY (`owner_position_id`) REFERENCES `productions_positions`(`id`),
	CONSTRAINT "productions_tasks_kind" CHECK("kind" IN ('task', 'milestone')),
	CONSTRAINT "productions_tasks_title" CHECK(length("title") BETWEEN 1 AND 120),
	CONSTRAINT "productions_tasks_detail" CHECK("detail" IS NULL OR length("detail") <= 2000),
	CONSTRAINT "productions_tasks_state" CHECK("state" IN ('open', 'done', 'not-needed')),
	CONSTRAINT "productions_tasks_done" CHECK(("state" = 'done') = ("done_at" IS NOT NULL)),
	CONSTRAINT "productions_tasks_not_needed" CHECK(("state" = 'not-needed') = ("not_needed_reason" IS NOT NULL)),
	CONSTRAINT "productions_tasks_reason" CHECK("not_needed_reason" IS NULL OR length("not_needed_reason") BETWEEN 1 AND 200),
	CONSTRAINT "productions_tasks_one_owner" CHECK("owner_position_id" IS NULL OR "owner_account_id" IS NULL)
);
--> statement-breakpoint
CREATE TABLE `productions_template_items` (
	`id` text PRIMARY KEY,
	`template_id` text NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`detail` text,
	`department_term_id` text,
	`owner_position_id` text,
	`anchor` text NOT NULL,
	`offset_days` integer DEFAULT 0 NOT NULL,
	`closes_when` text,
	`sort` integer DEFAULT 0 NOT NULL,
	CONSTRAINT `fk_productions_template_items_template_id_productions_templates_id_fk` FOREIGN KEY (`template_id`) REFERENCES `productions_templates`(`id`),
	CONSTRAINT `fk_productions_template_items_department_term_id_core_terms_id_fk` FOREIGN KEY (`department_term_id`) REFERENCES `core_terms`(`id`),
	CONSTRAINT `fk_productions_template_items_owner_position_id_productions_positions_id_fk` FOREIGN KEY (`owner_position_id`) REFERENCES `productions_positions`(`id`),
	CONSTRAINT "productions_template_items_kind" CHECK("kind" IN ('task', 'milestone')),
	CONSTRAINT "productions_template_items_title" CHECK(length("title") BETWEEN 1 AND 120),
	CONSTRAINT "productions_template_items_detail" CHECK("detail" IS NULL OR length("detail") <= 1000),
	CONSTRAINT "productions_template_items_anchor" CHECK("anchor" IN ('created', 'first-performance', 'last-performance')),
	CONSTRAINT "productions_template_items_offset" CHECK("offset_days" BETWEEN -365 AND 365)
);
--> statement-breakpoint
CREATE TABLE `productions_templates` (
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`description` text,
	`default_for_kind` text,
	`seed_key` text,
	`archived_at` integer,
	`created_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "productions_templates_name" CHECK(length("name") BETWEEN 1 AND 80),
	CONSTRAINT "productions_templates_description" CHECK("description" IS NULL OR length("description") <= 500),
	CONSTRAINT "productions_templates_kind" CHECK("default_for_kind" IS NULL OR "default_for_kind" IN ('own', 'visiting', 'hire', 'event'))
);
--> statement-breakpoint
CREATE INDEX `productions_tasks_production` ON `productions_tasks` (`production_id`,`state`,`due_on`);--> statement-breakpoint
CREATE INDEX `productions_tasks_owner` ON `productions_tasks` (`owner_account_id`,`state`);--> statement-breakpoint
CREATE UNIQUE INDEX `productions_tasks_from_item` ON `productions_tasks` (`production_id`,`template_item_id`);--> statement-breakpoint
CREATE INDEX `productions_template_items_template` ON `productions_template_items` (`template_id`,`sort`);--> statement-breakpoint
CREATE UNIQUE INDEX `productions_templates_default` ON `productions_templates` (`default_for_kind`) WHERE default_for_kind IS NOT NULL AND archived_at IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `productions_templates_seed` ON `productions_templates` (`seed_key`);