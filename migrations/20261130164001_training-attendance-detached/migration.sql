PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_training_lesson_progress` (
	`account_id` text NOT NULL,
	`section_id` text NOT NULL,
	`step_id` text NOT NULL,
	`reached_at` integer NOT NULL,
	CONSTRAINT `fk_training_lesson_progress_section_id_training_lesson_sections_id_fk` FOREIGN KEY (`section_id`) REFERENCES `training_lesson_sections`(`id`),
	CONSTRAINT `fk_training_lesson_progress_step_id_training_course_steps_id_fk` FOREIGN KEY (`step_id`) REFERENCES `training_course_steps`(`id`)
);
--> statement-breakpoint
INSERT INTO `__new_training_lesson_progress`(`account_id`, `section_id`, `step_id`, `reached_at`) SELECT `account_id`, `section_id`, `step_id`, `reached_at` FROM `training_lesson_progress`;--> statement-breakpoint
DROP TABLE `training_lesson_progress`;--> statement-breakpoint
ALTER TABLE `__new_training_lesson_progress` RENAME TO `training_lesson_progress`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_training_session_trainers` (
	`session_id` text NOT NULL,
	`account_id` text NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_training_session_trainers_session_id_training_sessions_id_fk` FOREIGN KEY (`session_id`) REFERENCES `training_sessions`(`id`)
);
--> statement-breakpoint
INSERT INTO `__new_training_session_trainers`(`session_id`, `account_id`, `created_at`) SELECT `session_id`, `account_id`, `created_at` FROM `training_session_trainers`;--> statement-breakpoint
DROP TABLE `training_session_trainers`;--> statement-breakpoint
ALTER TABLE `__new_training_session_trainers` RENAME TO `training_session_trainers`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
DROP INDEX IF EXISTS `training_session_places_once`;--> statement-breakpoint
CREATE UNIQUE INDEX `training_lesson_progress_once` ON `training_lesson_progress` (`account_id`,`section_id`) WHERE account_id <> 'acc_anonymous';--> statement-breakpoint
CREATE INDEX `training_lesson_progress_step` ON `training_lesson_progress` (`account_id`,`step_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `training_session_trainers_once` ON `training_session_trainers` (`session_id`,`account_id`) WHERE account_id <> 'acc_anonymous';--> statement-breakpoint
CREATE INDEX `training_session_trainers_account` ON `training_session_trainers` (`account_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `training_session_places_once_person` ON `training_session_places` (`session_id`,`account_id`) WHERE state != 'cancelled' AND account_id <> 'acc_anonymous';