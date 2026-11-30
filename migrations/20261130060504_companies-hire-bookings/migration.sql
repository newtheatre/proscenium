CREATE TABLE `companies_hire_bookings` (
	`id` text PRIMARY KEY,
	`engagement_id` text NOT NULL,
	`booking_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_companies_hire_bookings_engagement_id_companies_engagements_id_fk` FOREIGN KEY (`engagement_id`) REFERENCES `companies_engagements`(`id`)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `companies_hire_bookings_booking` ON `companies_hire_bookings` (`booking_id`);--> statement-breakpoint
CREATE INDEX `companies_hire_bookings_engagement` ON `companies_hire_bookings` (`engagement_id`);