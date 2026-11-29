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
CREATE UNIQUE INDEX `festival_exhibitions_production` ON `festival_exhibitions` (`production_id`);--> statement-breakpoint
CREATE INDEX `festival_works_exhibition` ON `festival_works` (`exhibition_id`,`sort`);--> statement-breakpoint
CREATE INDEX `festival_works_artist` ON `festival_works` (`artist_account_id`) WHERE "festival_works"."artist_account_id" IS NOT NULL;