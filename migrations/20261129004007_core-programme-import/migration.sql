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
ALTER TABLE `core_performances` ADD `import_id` text REFERENCES core_imports(id) ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE `core_performances` ADD `external_ref` text;--> statement-breakpoint
ALTER TABLE `core_productions` ADD `import_id` text REFERENCES core_imports(id) ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE `core_productions` ADD `external_ref` text;--> statement-breakpoint
CREATE INDEX `core_imports_created` ON `core_imports` (`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `core_performances_external_ref` ON `core_performances` (`external_ref`) WHERE "core_performances"."external_ref" IS NOT NULL;--> statement-breakpoint
CREATE INDEX `core_performances_import` ON `core_performances` (`import_id`) WHERE "core_performances"."import_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `core_productions_external_ref` ON `core_productions` (`external_ref`) WHERE "core_productions"."external_ref" IS NOT NULL;--> statement-breakpoint
CREATE INDEX `core_productions_import` ON `core_productions` (`import_id`) WHERE "core_productions"."import_id" IS NOT NULL;