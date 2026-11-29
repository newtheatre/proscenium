CREATE TABLE `governance_document_versions` (
	`id` text PRIMARY KEY,
	`document_id` text NOT NULL,
	`number` integer NOT NULL,
	`file_id` text,
	`policy_version_id` text,
	`change_note` text,
	`uploaded_by` text,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_governance_document_versions_document_id_governance_documents_id_fk` FOREIGN KEY (`document_id`) REFERENCES `governance_documents`(`id`),
	CONSTRAINT `fk_governance_document_versions_file_id_core_files_id_fk` FOREIGN KEY (`file_id`) REFERENCES `core_files`(`id`),
	CONSTRAINT `fk_governance_document_versions_policy_version_id_core_policy_versions_id_fk` FOREIGN KEY (`policy_version_id`) REFERENCES `core_policy_versions`(`id`),
	CONSTRAINT "governance_document_versions_from_one" CHECK("number" >= 1),
	CONSTRAINT "governance_document_versions_content" CHECK(("file_id" IS NULL) <> ("policy_version_id" IS NULL)),
	CONSTRAINT "governance_document_versions_note" CHECK("change_note" IS NULL OR length("change_note") <= 500)
);
--> statement-breakpoint
CREATE TABLE `governance_documents` (
	`id` text PRIMARY KEY,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`summary` text,
	`record_type` text,
	`record_id` text,
	`owner_post_id` text,
	`owner_account_id` text,
	`review_every_days` integer,
	`next_review_on` text,
	`visibility` text DEFAULT 'staff' NOT NULL,
	`policy_id` text,
	`retired_at` integer,
	`retired_by` text,
	`created_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_governance_documents_owner_post_id_governance_posts_id_fk` FOREIGN KEY (`owner_post_id`) REFERENCES `governance_posts`(`id`),
	CONSTRAINT "governance_documents_one_owner" CHECK(("owner_post_id" IS NULL) <> ("owner_account_id" IS NULL)),
	CONSTRAINT "governance_documents_record_pair" CHECK(("record_type" IS NULL) = ("record_id" IS NULL)),
	CONSTRAINT "governance_documents_title" CHECK(length("title") BETWEEN 1 AND 120),
	CONSTRAINT "governance_documents_summary" CHECK("summary" IS NULL OR length("summary") <= 500),
	CONSTRAINT "governance_documents_review_days" CHECK("review_every_days" IS NULL OR "review_every_days" BETWEEN 1 AND 3650),
	CONSTRAINT "governance_documents_visibility" CHECK("visibility" IN ('staff', 'members', 'public')),
	CONSTRAINT "governance_documents_review_day" CHECK("next_review_on" IS NULL OR "next_review_on" GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]')
);
--> statement-breakpoint
CREATE TABLE `governance_sign_offs` (
	`id` text PRIMARY KEY,
	`version_id` text NOT NULL,
	`kind` text NOT NULL,
	`account_id` text,
	`capacity` text,
	`signed_at` integer NOT NULL,
	CONSTRAINT `fk_governance_sign_offs_version_id_governance_document_versions_id_fk` FOREIGN KEY (`version_id`) REFERENCES `governance_document_versions`(`id`),
	CONSTRAINT "governance_sign_offs_kind" CHECK("kind" IN ('approved', 'reviewed-unchanged')),
	CONSTRAINT "governance_sign_offs_capacity" CHECK("capacity" IS NULL OR length("capacity") <= 80)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `governance_document_versions_number` ON `governance_document_versions` (`document_id`,`number`);--> statement-breakpoint
CREATE INDEX `governance_documents_record` ON `governance_documents` (`record_type`,`record_id`,`kind`);--> statement-breakpoint
CREATE INDEX `governance_documents_review` ON `governance_documents` (`next_review_on`);--> statement-breakpoint
CREATE INDEX `governance_documents_owner_post` ON `governance_documents` (`owner_post_id`);--> statement-breakpoint
CREATE INDEX `governance_documents_owner_account` ON `governance_documents` (`owner_account_id`);--> statement-breakpoint
CREATE INDEX `governance_sign_offs_version` ON `governance_sign_offs` (`version_id`);
--> statement-breakpoint
DROP TRIGGER IF EXISTS `governance_document_versions_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `governance_document_versions_append_only_delete` BEFORE DELETE ON `governance_document_versions` BEGIN SELECT RAISE(ABORT, 'append-only: governance_document_versions'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `governance_document_versions_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `governance_document_versions_append_only_update` BEFORE UPDATE ON `governance_document_versions` WHEN NOT (NEW.`id` IS OLD.`id` AND NEW.`document_id` IS OLD.`document_id` AND NEW.`number` IS OLD.`number` AND NEW.`file_id` IS OLD.`file_id` AND NEW.`policy_version_id` IS OLD.`policy_version_id` AND NEW.`change_note` IS OLD.`change_note` AND NEW.`uploaded_by` IS OLD.`uploaded_by` AND NEW.`created_at` IS OLD.`created_at`) BEGIN SELECT RAISE(ABORT, 'append-only: governance_document_versions'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `governance_sign_offs_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `governance_sign_offs_append_only_delete` BEFORE DELETE ON `governance_sign_offs` BEGIN SELECT RAISE(ABORT, 'append-only: governance_sign_offs'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `governance_sign_offs_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `governance_sign_offs_append_only_update` BEFORE UPDATE ON `governance_sign_offs` WHEN NOT (NEW.`id` IS OLD.`id` AND NEW.`version_id` IS OLD.`version_id` AND NEW.`kind` IS OLD.`kind` AND NEW.`account_id` IS OLD.`account_id` AND NEW.`capacity` IS OLD.`capacity` AND NEW.`signed_at` IS OLD.`signed_at`) BEGIN SELECT RAISE(ABORT, 'append-only: governance_sign_offs'); END;
