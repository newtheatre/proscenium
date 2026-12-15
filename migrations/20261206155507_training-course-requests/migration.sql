CREATE TABLE `training_course_requests` (
	`id` text PRIMARY KEY,
	`course_id` text NOT NULL,
	`account_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`answered_at` integer,
	CONSTRAINT `fk_training_course_requests_course_id_training_courses_id_fk` FOREIGN KEY (`course_id`) REFERENCES `training_courses`(`id`)
);
--> statement-breakpoint
ALTER TABLE `training_course_versions` ADD `duration_minutes` integer;--> statement-breakpoint
CREATE UNIQUE INDEX `training_course_requests_open` ON `training_course_requests` (`course_id`,`account_id`) WHERE answered_at IS NULL;--> statement-breakpoint
CREATE INDEX `training_course_requests_account` ON `training_course_requests` (`account_id`);