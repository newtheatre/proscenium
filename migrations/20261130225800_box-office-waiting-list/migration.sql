CREATE TABLE `box_office_waitlist_entries` (
	`id` text PRIMARY KEY,
	`performance_id` text NOT NULL,
	`band_id` text,
	`party_size` integer NOT NULL,
	`contact_email` text NOT NULL,
	`state` text DEFAULT 'waiting' NOT NULL,
	`offer_hold_id` text,
	`offer_token_hash` text,
	`offer_expires_at` integer,
	`leave_token_hash` text NOT NULL,
	`joined_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_box_office_waitlist_entries_band_id_box_office_bands_id_fk` FOREIGN KEY (`band_id`) REFERENCES `box_office_bands`(`id`),
	CONSTRAINT `fk_box_office_waitlist_entries_offer_hold_id_box_office_holds_id_fk` FOREIGN KEY (`offer_hold_id`) REFERENCES `box_office_holds`(`id`),
	CONSTRAINT "box_office_waitlist_entries_state" CHECK("state" IN ('waiting', 'offered', 'accepted', 'lapsed', 'left', 'closed')),
	CONSTRAINT "box_office_waitlist_entries_party" CHECK("party_size" > 0),
	CONSTRAINT "box_office_waitlist_entries_offered" CHECK("state" <> 'offered' OR ("offer_hold_id" IS NOT NULL AND "offer_token_hash" IS NOT NULL AND "offer_expires_at" IS NOT NULL))
);
--> statement-breakpoint
CREATE INDEX `box_office_waitlist_entries_queue` ON `box_office_waitlist_entries` (`performance_id`,`state`,`joined_at`);--> statement-breakpoint
CREATE INDEX `box_office_waitlist_entries_email` ON `box_office_waitlist_entries` (`contact_email`);--> statement-breakpoint
CREATE UNIQUE INDEX `box_office_waitlist_entries_offer` ON `box_office_waitlist_entries` (`offer_token_hash`) WHERE offer_token_hash IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `box_office_waitlist_entries_leave` ON `box_office_waitlist_entries` (`leave_token_hash`);--> statement-breakpoint
CREATE UNIQUE INDEX `box_office_waitlist_entries_once` ON `box_office_waitlist_entries` (`performance_id`,`contact_email`) WHERE state IN ('waiting', 'offered');