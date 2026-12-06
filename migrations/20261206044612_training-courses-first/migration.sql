CREATE TABLE `training_course_first` (
	`course_id` text NOT NULL,
	`first_course_id` text NOT NULL,
	`position` integer NOT NULL,
	CONSTRAINT `training_course_first_pk` PRIMARY KEY(`course_id`, `first_course_id`),
	CONSTRAINT `fk_training_course_first_course_id_training_courses_id_fk` FOREIGN KEY (`course_id`) REFERENCES `training_courses`(`id`),
	CONSTRAINT `fk_training_course_first_first_course_id_training_courses_id_fk` FOREIGN KEY (`first_course_id`) REFERENCES `training_courses`(`id`),
	CONSTRAINT "training_course_first_not_itself" CHECK("course_id" != "first_course_id"),
	CONSTRAINT "training_course_first_position" CHECK("position" BETWEEN 1 AND 10)
);
--> statement-breakpoint
CREATE INDEX `training_course_first_first` ON `training_course_first` (`first_course_id`);