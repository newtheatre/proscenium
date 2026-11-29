CREATE TABLE `governance_handover_items` (
	`id` text PRIMARY KEY,
	`pack_id` text NOT NULL,
	`text` text NOT NULL,
	`done_at` integer,
	`done_by` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_governance_handover_items_pack_id_governance_handover_packs_id_fk` FOREIGN KEY (`pack_id`) REFERENCES `governance_handover_packs`(`id`),
	CONSTRAINT "governance_handover_items_text" CHECK(length("text") BETWEEN 1 AND 200)
);
--> statement-breakpoint
CREATE TABLE `governance_handover_notes` (
	`id` text PRIMARY KEY,
	`pack_id` text NOT NULL,
	`heading` text NOT NULL,
	`body` text NOT NULL,
	`author_id` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_governance_handover_notes_pack_id_governance_handover_packs_id_fk` FOREIGN KEY (`pack_id`) REFERENCES `governance_handover_packs`(`id`),
	CONSTRAINT "governance_handover_notes_heading" CHECK(length("heading") BETWEEN 1 AND 100),
	CONSTRAINT "governance_handover_notes_body" CHECK(length("body") BETWEEN 1 AND 20000)
);
--> statement-breakpoint
CREATE TABLE `governance_handover_packs` (
	`id` text PRIMARY KEY,
	`post_id` text NOT NULL,
	`year_from` text NOT NULL,
	`term_id` text,
	`outgoing_account_id` text,
	`incoming_term_id` text,
	`state` text DEFAULT 'open' NOT NULL,
	`ready_at` integer,
	`received_at` integer,
	`received_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_governance_handover_packs_post_id_governance_posts_id_fk` FOREIGN KEY (`post_id`) REFERENCES `governance_posts`(`id`),
	CONSTRAINT `fk_governance_handover_packs_term_id_governance_terms_id_fk` FOREIGN KEY (`term_id`) REFERENCES `governance_terms`(`id`),
	CONSTRAINT `fk_governance_handover_packs_incoming_term_id_governance_terms_id_fk` FOREIGN KEY (`incoming_term_id`) REFERENCES `governance_terms`(`id`),
	CONSTRAINT "governance_handover_packs_state" CHECK("state" IN ('open', 'ready', 'received')),
	CONSTRAINT "governance_handover_packs_year_from" CHECK("year_from" GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
	CONSTRAINT "governance_handover_packs_ready" CHECK(("state" = 'open') = ("ready_at" IS NULL)),
	CONSTRAINT "governance_handover_packs_received" CHECK(("state" = 'received') = ("received_at" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE `governance_handover_sections` (
	`pack_id` text NOT NULL,
	`section` text NOT NULL,
	`blocks` text,
	`taken_at` integer NOT NULL,
	CONSTRAINT `governance_handover_sections_pk` PRIMARY KEY(`pack_id`, `section`),
	CONSTRAINT `fk_governance_handover_sections_pack_id_governance_handover_packs_id_fk` FOREIGN KEY (`pack_id`) REFERENCES `governance_handover_packs`(`id`)
);
--> statement-breakpoint
CREATE TABLE `governance_post_checklist_items` (
	`id` text PRIMARY KEY,
	`post_id` text NOT NULL,
	`text` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`archived_at` integer,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_governance_post_checklist_items_post_id_governance_posts_id_fk` FOREIGN KEY (`post_id`) REFERENCES `governance_posts`(`id`),
	CONSTRAINT "governance_post_checklist_items_text" CHECK(length("text") BETWEEN 1 AND 200)
);
--> statement-breakpoint
CREATE INDEX `governance_handover_items_pack` ON `governance_handover_items` (`pack_id`,`sort_order`);--> statement-breakpoint
CREATE INDEX `governance_handover_notes_pack` ON `governance_handover_notes` (`pack_id`,`sort_order`);--> statement-breakpoint
CREATE UNIQUE INDEX `governance_handover_packs_year` ON `governance_handover_packs` (`post_id`,`year_from`);--> statement-breakpoint
CREATE INDEX `governance_handover_packs_outgoing` ON `governance_handover_packs` (`outgoing_account_id`);--> statement-breakpoint
CREATE INDEX `governance_post_checklist_items_post` ON `governance_post_checklist_items` (`post_id`,`sort_order`);