DROP TRIGGER IF EXISTS `core_setting_changes_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `core_setting_changes_append_only_delete` BEFORE DELETE ON `core_setting_changes` WHEN NOT (OLD.`at` < unixepoch() * 1000 - 31536000000) BEGIN SELECT RAISE(ABORT, 'append-only: core_setting_changes'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `core_setting_changes_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `core_setting_changes_append_only_update` BEFORE UPDATE ON `core_setting_changes` WHEN NOT (NEW.`id` IS OLD.`id` AND NEW.`key` IS OLD.`key` AND NEW.`old_value` IS OLD.`old_value` AND NEW.`new_value` IS OLD.`new_value` AND (NEW.`reason` IS OLD.`reason` OR NEW.`reason` IS '[removed]') AND NEW.`at` IS OLD.`at` AND NEW.`actor` IS OLD.`actor`) BEGIN SELECT RAISE(ABORT, 'append-only: core_setting_changes'); END;
