DROP INDEX IF EXISTS `training_records_awarded`;--> statement-breakpoint
CREATE UNIQUE INDEX `training_records_awarded_person` ON `training_records` (`account_id`,`course_id`) WHERE status = 'awarded' AND account_id <> 'acc_anonymous';
--> statement-breakpoint
DROP TRIGGER IF EXISTS `training_sign_offs_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `training_sign_offs_append_only_delete` BEFORE DELETE ON `training_sign_offs` BEGIN SELECT RAISE(ABORT, 'append-only: training_sign_offs'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `training_sign_offs_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `training_sign_offs_append_only_update` BEFORE UPDATE ON `training_sign_offs` WHEN NOT (NEW.`id` IS OLD.`id` AND (NEW.`account_id` IS OLD.`account_id` OR NEW.`account_id` IS 'acc_anonymous') AND NEW.`course_id` IS OLD.`course_id` AND NEW.`step_id` IS OLD.`step_id` AND NEW.`kind` IS OLD.`kind` AND NEW.`signed_by` IS OLD.`signed_by` AND NEW.`occurred_on` IS OLD.`occurred_on` AND NEW.`place_id` IS OLD.`place_id` AND NEW.`evidence_id` IS OLD.`evidence_id` AND NEW.`attempt_id` IS OLD.`attempt_id` AND NEW.`source_id` IS OLD.`source_id` AND NEW.`source_ref` IS OLD.`source_ref` AND NEW.`confirmed_by` IS OLD.`confirmed_by` AND NEW.`voids_id` IS OLD.`voids_id` AND (NEW.`note` IS OLD.`note` OR NEW.`note` IS '[removed]') AND NEW.`created_at` IS OLD.`created_at`) BEGIN SELECT RAISE(ABORT, 'append-only: training_sign_offs'); END;
