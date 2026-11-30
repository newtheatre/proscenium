CREATE TABLE `programme_planning_company_moves` (
	`merge_id` text NOT NULL,
	`entry_id` text NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `programme_planning_company_moves_pk` PRIMARY KEY(`merge_id`, `entry_id`),
	CONSTRAINT `fk_programme_planning_company_moves_entry_id_programme_planning_entries_id_fk` FOREIGN KEY (`entry_id`) REFERENCES `programme_planning_entries`(`id`)
);
--> statement-breakpoint
CREATE TABLE `programme_planning_entry_people` (
	`entry_id` text NOT NULL,
	`account_id` text NOT NULL,
	`role` text NOT NULL,
	`told` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `programme_planning_entry_people_pk` PRIMARY KEY(`entry_id`, `account_id`),
	CONSTRAINT `fk_programme_planning_entry_people_entry_id_programme_planning_entries_id_fk` FOREIGN KEY (`entry_id`) REFERENCES `programme_planning_entries`(`id`),
	CONSTRAINT "programme_planning_entry_people_role" CHECK("role" IN ('contact', 'member'))
);
--> statement-breakpoint
CREATE INDEX `programme_planning_entry_people_account` ON `programme_planning_entry_people` (`account_id`);
--> statement-breakpoint
-- search-index: programme_planning_entries title
DROP TRIGGER IF EXISTS `programme_planning_entries_search_insert`;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `programme_planning_entries_search_delete`;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `programme_planning_entries_search_update`;
--> statement-breakpoint
DROP TABLE IF EXISTS `programme_planning_entries_search`;
--> statement-breakpoint
CREATE VIRTUAL TABLE `programme_planning_entries_search` USING fts5(`title`, content='programme_planning_entries', content_rowid='rowid', tokenize='trigram remove_diacritics 1');
--> statement-breakpoint
INSERT INTO `programme_planning_entries_search` (`programme_planning_entries_search`, rank) VALUES ('secure-delete', 1);
--> statement-breakpoint
CREATE TRIGGER `programme_planning_entries_search_insert` AFTER INSERT ON `programme_planning_entries` BEGIN INSERT INTO `programme_planning_entries_search` (rowid, `title`) VALUES (new.rowid, new.`title`); END;
--> statement-breakpoint
CREATE TRIGGER `programme_planning_entries_search_delete` AFTER DELETE ON `programme_planning_entries` BEGIN INSERT INTO `programme_planning_entries_search` (`programme_planning_entries_search`, rowid, `title`) VALUES ('delete', old.rowid, old.`title`); END;
--> statement-breakpoint
CREATE TRIGGER `programme_planning_entries_search_update` AFTER UPDATE OF `title` ON `programme_planning_entries` BEGIN INSERT INTO `programme_planning_entries_search` (`programme_planning_entries_search`, rowid, `title`) VALUES ('delete', old.rowid, old.`title`); INSERT INTO `programme_planning_entries_search` (rowid, `title`) VALUES (new.rowid, new.`title`); END;
--> statement-breakpoint
INSERT INTO `programme_planning_entries_search` (`programme_planning_entries_search`) VALUES ('rebuild');
