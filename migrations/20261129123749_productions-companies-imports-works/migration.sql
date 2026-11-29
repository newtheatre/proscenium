CREATE TABLE `companies_merges` (
	`id` text PRIMARY KEY,
	`survivor_id` text NOT NULL,
	`merged_id` text NOT NULL,
	`moved` text NOT NULL,
	`merged_by` text,
	`undone_at` integer,
	`undone_by` text,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_companies_merges_survivor_id_companies_companies_id_fk` FOREIGN KEY (`survivor_id`) REFERENCES `companies_companies`(`id`),
	CONSTRAINT `fk_companies_merges_merged_id_companies_companies_id_fk` FOREIGN KEY (`merged_id`) REFERENCES `companies_companies`(`id`),
	CONSTRAINT "companies_merges_two" CHECK("survivor_id" <> "merged_id")
);
--> statement-breakpoint
CREATE TABLE `core_imports` (
	`id` text PRIMARY KEY,
	`kind` text NOT NULL,
	`file_id` text,
	`source_url` text,
	`season_id` text NOT NULL,
	`collection_id` text,
	`mapping` text NOT NULL,
	`summary` text NOT NULL,
	`state` text DEFAULT 'previewed' NOT NULL,
	`done` integer DEFAULT 0 NOT NULL,
	`failure` text,
	`created_by` text,
	`created_at` integer NOT NULL,
	`applied_at` integer,
	`undone_at` integer,
	CONSTRAINT `fk_core_imports_file_id_core_files_id_fk` FOREIGN KEY (`file_id`) REFERENCES `core_files`(`id`) ON DELETE SET NULL,
	CONSTRAINT `fk_core_imports_season_id_core_seasons_id_fk` FOREIGN KEY (`season_id`) REFERENCES `core_seasons`(`id`) ON DELETE RESTRICT,
	CONSTRAINT `fk_core_imports_collection_id_core_collections_id_fk` FOREIGN KEY (`collection_id`) REFERENCES `core_collections`(`id`) ON DELETE SET NULL,
	CONSTRAINT "core_imports_kind" CHECK("kind" IN ('spreadsheet', 'pretalx')),
	CONSTRAINT "core_imports_state" CHECK("state" IN ('previewed', 'applying', 'applied', 'undoing', 'undone', 'failed')),
	CONSTRAINT "core_imports_source" CHECK("source_url" IS NULL OR ("source_url" LIKE 'https://_%' AND length("source_url") <= 500)),
	CONSTRAINT "core_imports_failure" CHECK("failure" IS NULL OR length("failure") <= 300)
);
--> statement-breakpoint
CREATE TABLE `festival_exhibitions` (
	`id` text PRIMARY KEY,
	`production_id` text NOT NULL,
	`works_from` integer,
	`show_prices` integer DEFAULT true NOT NULL,
	`enquiries` text DEFAULT 'none' NOT NULL,
	`enquiries_email` text,
	`order_by` text DEFAULT 'manual' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_festival_exhibitions_production_id_core_productions_id_fk` FOREIGN KEY (`production_id`) REFERENCES `core_productions`(`id`),
	CONSTRAINT "festival_exhibitions_enquiries" CHECK("enquiries" IN ('none', 'email')),
	CONSTRAINT "festival_exhibitions_email" CHECK("enquiries" != 'email' OR "enquiries_email" IS NOT NULL),
	CONSTRAINT "festival_exhibitions_order_by" CHECK("order_by" IN ('manual', 'artist', 'title'))
);
--> statement-breakpoint
CREATE TABLE `festival_works` (
	`id` text PRIMARY KEY,
	`exhibition_id` text NOT NULL,
	`title` text NOT NULL,
	`artist_name` text NOT NULL,
	`artist_account_id` text,
	`medium` text,
	`dimensions` text,
	`year` integer,
	`description` text,
	`location` text,
	`sale` text DEFAULT 'not-for-sale' NOT NULL,
	`price` integer,
	`image_shown` integer DEFAULT false NOT NULL,
	`image_credit` text,
	`state` text DEFAULT 'draft' NOT NULL,
	`sort` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_festival_works_exhibition_id_festival_exhibitions_id_fk` FOREIGN KEY (`exhibition_id`) REFERENCES `festival_exhibitions`(`id`),
	CONSTRAINT "festival_works_title" CHECK(length("title") BETWEEN 1 AND 120),
	CONSTRAINT "festival_works_artist_name" CHECK(length("artist_name") BETWEEN 1 AND 120),
	CONSTRAINT "festival_works_medium" CHECK(("medium" IS NULL OR length("medium") BETWEEN 1 AND 120)),
	CONSTRAINT "festival_works_dimensions" CHECK(("dimensions" IS NULL OR length("dimensions") BETWEEN 1 AND 60)),
	CONSTRAINT "festival_works_description" CHECK(("description" IS NULL OR length("description") BETWEEN 1 AND 1000)),
	CONSTRAINT "festival_works_location" CHECK(("location" IS NULL OR length("location") BETWEEN 1 AND 40)),
	CONSTRAINT "festival_works_image_credit" CHECK(("image_credit" IS NULL OR length("image_credit") BETWEEN 1 AND 120)),
	CONSTRAINT "festival_works_year" CHECK("year" IS NULL OR "year" BETWEEN 1000 AND 9999),
	CONSTRAINT "festival_works_sale" CHECK("sale" IN ('not-for-sale', 'for-sale', 'sold')),
	CONSTRAINT "festival_works_price" CHECK(("price" IS NULL OR "price" >= 0) AND ("sale" != 'for-sale' OR "state" = 'draft' OR "price" IS NOT NULL)),
	CONSTRAINT "festival_works_state" CHECK("state" IN ('draft', 'shown', 'withdrawn'))
);
--> statement-breakpoint
CREATE TABLE `productions_licence_fees` (
	`id` text PRIMARY KEY,
	`licence_id` text NOT NULL,
	`kind` text NOT NULL,
	`amount_minor` integer NOT NULL,
	`estimated` integer DEFAULT false NOT NULL,
	`due_on` text NOT NULL,
	`settled_on` text,
	`withdrawn_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_productions_licence_fees_licence_id_productions_licences_id_fk` FOREIGN KEY (`licence_id`) REFERENCES `productions_licences`(`id`),
	CONSTRAINT "productions_licence_fees_kind" CHECK("kind" IN ('deposit', 'advance', 'flat', 'royalty', 'materials-hire', 'other')),
	CONSTRAINT "productions_licence_fees_amount" CHECK("amount_minor" >= 0)
);
--> statement-breakpoint
CREATE TABLE `productions_licence_materials` (
	`id` text PRIMARY KEY,
	`licence_id` text NOT NULL,
	`description` text NOT NULL,
	`quantity` integer DEFAULT 1 NOT NULL,
	`received_on` text,
	`due_back_on` text,
	`returned_on` text,
	`deposit_minor` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_productions_licence_materials_licence_id_productions_licences_id_fk` FOREIGN KEY (`licence_id`) REFERENCES `productions_licences`(`id`),
	CONSTRAINT "productions_licence_materials_description" CHECK(length("description") BETWEEN 1 AND 120),
	CONSTRAINT "productions_licence_materials_quantity" CHECK("quantity" >= 1),
	CONSTRAINT "productions_licence_materials_deposit" CHECK("deposit_minor" IS NULL OR "deposit_minor" >= 0)
);
--> statement-breakpoint
CREATE TABLE `productions_licences` (
	`id` text PRIMARY KEY,
	`production_id` text NOT NULL,
	`work_title` text NOT NULL,
	`authors` text,
	`kind` text NOT NULL,
	`rights_holder_id` text,
	`state` text DEFAULT 'to-apply' NOT NULL,
	`not_needed_reason` text,
	`applied_on` text,
	`decided_on` text,
	`reference` text,
	`performances_licensed` integer,
	`licensed_from` text,
	`licensed_to` text,
	`capacity_limit` integer,
	`restrictions` text,
	`billing_wording` text,
	`billing_note` text,
	`recording` text DEFAULT 'no' NOT NULL,
	`fee_basis` text DEFAULT 'none' NOT NULL,
	`flat_minor` integer,
	`royalty_bp` integer,
	`minimum_minor` integer,
	`royalty_measure` text,
	`currency` text NOT NULL,
	`return_due_on` text,
	`return_due_pinned` integer DEFAULT false NOT NULL,
	`return_sent_on` text,
	`return_snapshot` text,
	`sort` integer DEFAULT 0 NOT NULL,
	`created_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_productions_licences_production_id_core_productions_id_fk` FOREIGN KEY (`production_id`) REFERENCES `core_productions`(`id`),
	CONSTRAINT `fk_productions_licences_rights_holder_id_productions_rights_holders_id_fk` FOREIGN KEY (`rights_holder_id`) REFERENCES `productions_rights_holders`(`id`),
	CONSTRAINT "productions_licences_title" CHECK(length("work_title") BETWEEN 1 AND 200),
	CONSTRAINT "productions_licences_authors" CHECK("authors" IS NULL OR length("authors") <= 200),
	CONSTRAINT "productions_licences_kind" CHECK("kind" IN ('performance', 'music', 'materials-only', 'other')),
	CONSTRAINT "productions_licences_state" CHECK("state" IN ('to-apply', 'applied', 'granted', 'refused', 'withdrawn', 'not-needed', 'held-by-company')),
	CONSTRAINT "productions_licences_not_needed" CHECK(("state" = 'not-needed') = ("not_needed_reason" IS NOT NULL)),
	CONSTRAINT "productions_licences_reason" CHECK("not_needed_reason" IS NULL OR "not_needed_reason" IN ('public-domain', 'original-work', 'devised', 'other')),
	CONSTRAINT "productions_licences_applied" CHECK("state" NOT IN ('applied', 'granted', 'refused') OR "applied_on" IS NOT NULL),
	CONSTRAINT "productions_licences_decided" CHECK("state" NOT IN ('granted', 'refused') OR "decided_on" IS NOT NULL),
	CONSTRAINT "productions_licences_reference" CHECK("reference" IS NULL OR length("reference") <= 60),
	CONSTRAINT "productions_licences_performances" CHECK("performances_licensed" IS NULL OR "performances_licensed" >= 1),
	CONSTRAINT "productions_licences_dates" CHECK("licensed_from" IS NULL OR "licensed_to" IS NULL OR "licensed_to" >= "licensed_from"),
	CONSTRAINT "productions_licences_capacity" CHECK("capacity_limit" IS NULL OR "capacity_limit" >= 1),
	CONSTRAINT "productions_licences_restrictions" CHECK("restrictions" IS NULL OR length("restrictions") <= 2000),
	CONSTRAINT "productions_licences_billing" CHECK("billing_wording" IS NULL OR length("billing_wording") <= 500),
	CONSTRAINT "productions_licences_billing_note" CHECK("billing_note" IS NULL OR length("billing_note") <= 500),
	CONSTRAINT "productions_licences_recording" CHECK("recording" IN ('no', 'archive-only', 'allowed')),
	CONSTRAINT "productions_licences_basis" CHECK("fee_basis" IN ('none', 'flat', 'per-performance', 'royalty', 'royalty-with-minimum')),
	CONSTRAINT "productions_licences_flat" CHECK("fee_basis" NOT IN ('flat', 'per-performance') OR "state" <> 'granted' OR "flat_minor" IS NOT NULL),
	CONSTRAINT "productions_licences_royalty" CHECK("fee_basis" NOT IN ('royalty', 'royalty-with-minimum') OR "state" <> 'granted' OR ("royalty_bp" IS NOT NULL AND "royalty_measure" IS NOT NULL)),
	CONSTRAINT "productions_licences_minimum" CHECK("fee_basis" <> 'royalty-with-minimum' OR "state" <> 'granted' OR "minimum_minor" IS NOT NULL),
	CONSTRAINT "productions_licences_money" CHECK(("flat_minor" IS NULL OR "flat_minor" >= 0) AND ("minimum_minor" IS NULL OR "minimum_minor" >= 0)),
	CONSTRAINT "productions_licences_bp" CHECK("royalty_bp" IS NULL OR "royalty_bp" BETWEEN 1 AND 5000),
	CONSTRAINT "productions_licences_measure" CHECK("royalty_measure" IS NULL OR "royalty_measure" IN ('box-office.gross', 'box-office.net', 'box-office.net-of-vat')),
	CONSTRAINT "productions_licences_snapshot" CHECK(("return_snapshot" IS NULL) = ("return_sent_on" IS NULL))
);
--> statement-breakpoint
CREATE TABLE `productions_report_notes` (
	`id` text PRIMARY KEY,
	`report_id` text NOT NULL,
	`kind` text NOT NULL,
	`replaces_id` text,
	`department_term_id` text,
	`body` text NOT NULL,
	`action` integer DEFAULT false NOT NULL,
	`author_id` text NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_productions_report_notes_report_id_productions_show_reports_id_fk` FOREIGN KEY (`report_id`) REFERENCES `productions_show_reports`(`id`),
	CONSTRAINT `fk_productions_report_notes_replaces_id_productions_report_notes_id_fk` FOREIGN KEY (`replaces_id`) REFERENCES `productions_report_notes`(`id`),
	CONSTRAINT `fk_productions_report_notes_department_term_id_core_terms_id_fk` FOREIGN KEY (`department_term_id`) REFERENCES `core_terms`(`id`),
	CONSTRAINT "productions_report_notes_kind" CHECK("kind" IN ('note', 'addendum', 'correction')),
	CONSTRAINT "productions_report_notes_replaces" CHECK(("kind" = 'correction') = ("replaces_id" IS NOT NULL)),
	CONSTRAINT "productions_report_notes_body" CHECK(length("body") BETWEEN 1 AND 2000)
);
--> statement-breakpoint
CREATE TABLE `productions_report_timings` (
	`id` text PRIMARY KEY,
	`report_id` text NOT NULL,
	`kind` text NOT NULL,
	`act` integer,
	`at` integer NOT NULL,
	`source` text NOT NULL,
	`front_of_house_timing_id` text,
	`recorded_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_productions_report_timings_report_id_productions_show_reports_id_fk` FOREIGN KEY (`report_id`) REFERENCES `productions_show_reports`(`id`),
	CONSTRAINT "productions_report_timings_kind" CHECK("kind" IN ('half', 'quarter', 'five', 'beginners', 'clearance', 'act-up', 'act-down', 'hold-start', 'hold-end', 'show-stop', 'show-resume')),
	CONSTRAINT "productions_report_timings_source" CHECK("source" IN ('typed', 'front-of-house', 'show-call')),
	CONSTRAINT "productions_report_timings_act" CHECK(("kind" IN ('act-up', 'act-down')) = ("act" IS NOT NULL) AND ("act" IS NULL OR "act" BETWEEN 1 AND 9))
);
--> statement-breakpoint
CREATE TABLE `productions_rights_holders` (
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`website` text,
	`licensing_email` text,
	`note` text,
	`archived_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "productions_rights_holders_name_length" CHECK(length("name") BETWEEN 1 AND 120),
	CONSTRAINT "productions_rights_holders_website" CHECK("website" IS NULL OR "website" LIKE 'https://%'),
	CONSTRAINT "productions_rights_holders_note" CHECK("note" IS NULL OR length("note") <= 1000)
);
--> statement-breakpoint
CREATE TABLE `productions_show_reports` (
	`id` text PRIMARY KEY,
	`performance_id` text NOT NULL,
	`production_id` text NOT NULL,
	`state` text DEFAULT 'draft' NOT NULL,
	`summary` text,
	`show_stopped` integer DEFAULT false NOT NULL,
	`started_by` text,
	`submitted_at` integer,
	`submitted_by` text,
	`snapshot` text,
	`distributed_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_productions_show_reports_performance_id_core_performances_id_fk` FOREIGN KEY (`performance_id`) REFERENCES `core_performances`(`id`),
	CONSTRAINT `fk_productions_show_reports_production_id_core_productions_id_fk` FOREIGN KEY (`production_id`) REFERENCES `core_productions`(`id`),
	CONSTRAINT "productions_show_reports_state" CHECK("state" IN ('draft', 'submitted')),
	CONSTRAINT "productions_show_reports_summary" CHECK("summary" IS NULL OR length("summary") <= 2000),
	CONSTRAINT "productions_show_reports_submitted" CHECK(("state" = 'submitted') = ("submitted_at" IS NOT NULL AND "snapshot" IS NOT NULL))
);
--> statement-breakpoint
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
	`from_note_id` text,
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
	CONSTRAINT `fk_productions_tasks_from_note_id_productions_report_notes_id_fk` FOREIGN KEY (`from_note_id`) REFERENCES `productions_report_notes`(`id`),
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
ALTER TABLE `companies_settlement_lines` ADD `rate_bp` integer;--> statement-breakpoint
ALTER TABLE `companies_settlement_lines` ADD `of_minor` integer;--> statement-breakpoint
ALTER TABLE `companies_settlements` ADD `answered_at` integer;--> statement-breakpoint
ALTER TABLE `core_performances` ADD `import_id` text REFERENCES core_imports(id) ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE `core_performances` ADD `external_ref` text;--> statement-breakpoint
ALTER TABLE `core_productions` ADD `import_id` text REFERENCES core_imports(id) ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE `core_productions` ADD `external_ref` text;--> statement-breakpoint
CREATE INDEX `companies_merges_merged` ON `companies_merges` (`merged_id`);--> statement-breakpoint
CREATE INDEX `core_imports_created` ON `core_imports` (`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `core_performances_external_ref` ON `core_performances` (`external_ref`) WHERE "core_performances"."external_ref" IS NOT NULL;--> statement-breakpoint
CREATE INDEX `core_performances_import` ON `core_performances` (`import_id`) WHERE "core_performances"."import_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `core_productions_external_ref` ON `core_productions` (`external_ref`) WHERE "core_productions"."external_ref" IS NOT NULL;--> statement-breakpoint
CREATE INDEX `core_productions_import` ON `core_productions` (`import_id`) WHERE "core_productions"."import_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `festival_exhibitions_production` ON `festival_exhibitions` (`production_id`);--> statement-breakpoint
CREATE INDEX `festival_works_exhibition` ON `festival_works` (`exhibition_id`,`sort`);--> statement-breakpoint
CREATE INDEX `festival_works_artist` ON `festival_works` (`artist_account_id`) WHERE "festival_works"."artist_account_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX `productions_licence_fees_licence` ON `productions_licence_fees` (`licence_id`,`due_on`);--> statement-breakpoint
CREATE INDEX `productions_licence_materials_licence` ON `productions_licence_materials` (`licence_id`);--> statement-breakpoint
CREATE INDEX `productions_licence_materials_due` ON `productions_licence_materials` (`returned_on`,`due_back_on`);--> statement-breakpoint
CREATE INDEX `productions_licences_production` ON `productions_licences` (`production_id`,`sort`);--> statement-breakpoint
CREATE INDEX `productions_licences_holder` ON `productions_licences` (`rights_holder_id`);--> statement-breakpoint
CREATE INDEX `productions_licences_return` ON `productions_licences` (`return_sent_on`,`return_due_on`);--> statement-breakpoint
CREATE INDEX `productions_report_notes_report` ON `productions_report_notes` (`report_id`,`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `productions_report_timings_once` ON `productions_report_timings` (`report_id`,`kind`,`act`) WHERE "productions_report_timings"."kind" NOT IN ('hold-start', 'hold-end');--> statement-breakpoint
CREATE INDEX `productions_report_timings_report` ON `productions_report_timings` (`report_id`,`at`);--> statement-breakpoint
CREATE UNIQUE INDEX `productions_rights_holders_name` ON `productions_rights_holders` (`name`) WHERE archived_at IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `productions_show_reports_performance` ON `productions_show_reports` (`performance_id`);--> statement-breakpoint
CREATE INDEX `productions_show_reports_production` ON `productions_show_reports` (`production_id`,`state`);--> statement-breakpoint
CREATE INDEX `productions_tasks_production` ON `productions_tasks` (`production_id`,`state`,`due_on`);--> statement-breakpoint
CREATE INDEX `productions_tasks_owner` ON `productions_tasks` (`owner_account_id`,`state`);--> statement-breakpoint
CREATE UNIQUE INDEX `productions_tasks_from_item` ON `productions_tasks` (`production_id`,`template_item_id`);--> statement-breakpoint
CREATE INDEX `productions_template_items_template` ON `productions_template_items` (`template_id`,`sort`);--> statement-breakpoint
CREATE UNIQUE INDEX `productions_templates_default` ON `productions_templates` (`default_for_kind`) WHERE default_for_kind IS NOT NULL AND archived_at IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `productions_templates_seed` ON `productions_templates` (`seed_key`);
--> statement-breakpoint
DROP TRIGGER IF EXISTS `productions_report_notes_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `productions_report_notes_append_only_delete` BEFORE DELETE ON `productions_report_notes` BEGIN SELECT RAISE(ABORT, 'append-only: productions_report_notes'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `productions_report_notes_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `productions_report_notes_append_only_update` BEFORE UPDATE ON `productions_report_notes` WHEN NOT (NEW.`id` IS OLD.`id` AND NEW.`report_id` IS OLD.`report_id` AND NEW.`kind` IS OLD.`kind` AND NEW.`replaces_id` IS OLD.`replaces_id` AND NEW.`department_term_id` IS OLD.`department_term_id` AND NEW.`body` IS OLD.`body` AND NEW.`action` IS OLD.`action` AND NEW.`author_id` IS OLD.`author_id` AND NEW.`created_at` IS OLD.`created_at`) BEGIN SELECT RAISE(ABORT, 'append-only: productions_report_notes'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `companies_settlements_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `companies_settlements_append_only_delete` BEFORE DELETE ON `companies_settlements` BEGIN SELECT RAISE(ABORT, 'append-only: companies_settlements'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `companies_settlements_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `companies_settlements_append_only_update` BEFORE UPDATE ON `companies_settlements` WHEN NOT (NEW.`id` IS OLD.`id` AND NEW.`engagement_id` IS OLD.`engagement_id` AND NEW.`version` IS OLD.`version` AND NEW.`supersedes_id` IS OLD.`supersedes_id` AND NEW.`agreement_id` IS OLD.`agreement_id` AND NEW.`statement_as_of` IS OLD.`statement_as_of` AND NEW.`gross_minor` IS OLD.`gross_minor` AND NEW.`fees_minor` IS OLD.`fees_minor` AND NEW.`refunds_minor` IS OLD.`refunds_minor` AND NEW.`basis_minor` IS OLD.`basis_minor` AND NEW.`balance_minor` IS OLD.`balance_minor` AND NEW.`currency` IS OLD.`currency` AND NEW.`prepared_by` IS OLD.`prepared_by` AND NEW.`created_at` IS OLD.`created_at`) BEGIN SELECT RAISE(ABORT, 'append-only: companies_settlements'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `companies_settlement_lines_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `companies_settlement_lines_append_only_delete` BEFORE DELETE ON `companies_settlement_lines` BEGIN SELECT RAISE(ABORT, 'append-only: companies_settlement_lines'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `companies_settlement_lines_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `companies_settlement_lines_append_only_update` BEFORE UPDATE ON `companies_settlement_lines` WHEN NOT (NEW.`id` IS OLD.`id` AND NEW.`settlement_id` IS OLD.`settlement_id` AND NEW.`kind` IS OLD.`kind` AND NEW.`label` IS OLD.`label` AND NEW.`amount_minor` IS OLD.`amount_minor` AND NEW.`source_ref` IS OLD.`source_ref` AND NEW.`rate_bp` IS OLD.`rate_bp` AND NEW.`of_minor` IS OLD.`of_minor` AND NEW.`posts` IS OLD.`posts` AND NEW.`sort` IS OLD.`sort` AND NEW.`created_at` IS OLD.`created_at` AND NEW.`updated_at` IS OLD.`updated_at`) BEGIN SELECT RAISE(ABORT, 'append-only: companies_settlement_lines'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `companies_merges_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `companies_merges_append_only_delete` BEFORE DELETE ON `companies_merges` BEGIN SELECT RAISE(ABORT, 'append-only: companies_merges'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `companies_merges_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `companies_merges_append_only_update` BEFORE UPDATE ON `companies_merges` WHEN NOT (NEW.`id` IS OLD.`id` AND NEW.`survivor_id` IS OLD.`survivor_id` AND NEW.`merged_id` IS OLD.`merged_id` AND NEW.`moved` IS OLD.`moved` AND NEW.`merged_by` IS OLD.`merged_by` AND NEW.`created_at` IS OLD.`created_at`) BEGIN SELECT RAISE(ABORT, 'append-only: companies_merges'); END;
