CREATE TABLE `governance_actions` (
	`id` text PRIMARY KEY,
	`body_id` text NOT NULL,
	`meeting_id` text,
	`item_id` text,
	`words` text NOT NULL,
	`owner_post_id` text,
	`owner_account_id` text,
	`due_on` text,
	`state` text DEFAULT 'open' NOT NULL,
	`closed_by` text,
	`closed_at` integer,
	`close_note` text,
	`reminded_for` text,
	`overdue_told_on` text,
	`created_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_governance_actions_body_id_governance_bodies_id_fk` FOREIGN KEY (`body_id`) REFERENCES `governance_bodies`(`id`),
	CONSTRAINT `fk_governance_actions_meeting_id_governance_meetings_id_fk` FOREIGN KEY (`meeting_id`) REFERENCES `governance_meetings`(`id`),
	CONSTRAINT `fk_governance_actions_item_id_governance_meeting_items_id_fk` FOREIGN KEY (`item_id`) REFERENCES `governance_meeting_items`(`id`),
	CONSTRAINT `fk_governance_actions_owner_post_id_governance_posts_id_fk` FOREIGN KEY (`owner_post_id`) REFERENCES `governance_posts`(`id`),
	CONSTRAINT "governance_actions_one_owner" CHECK(("owner_post_id" IS NULL) <> ("owner_account_id" IS NULL)),
	CONSTRAINT "governance_actions_state" CHECK("state" IN ('open', 'done', 'dropped')),
	CONSTRAINT "governance_actions_closed" CHECK(("state" = 'open') = ("closed_at" IS NULL)),
	CONSTRAINT "governance_actions_words" CHECK(length("words") BETWEEN 1 AND 1000),
	CONSTRAINT "governance_actions_note" CHECK("close_note" IS NULL OR length("close_note") <= 500),
	CONSTRAINT "governance_actions_due" CHECK("due_on" IS NULL OR "due_on" GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]')
);
--> statement-breakpoint
CREATE INDEX `governance_actions_owner_account` ON `governance_actions` (`owner_account_id`,`state`);--> statement-breakpoint
CREATE INDEX `governance_actions_owner_post` ON `governance_actions` (`owner_post_id`,`state`);--> statement-breakpoint
CREATE INDEX `governance_actions_body` ON `governance_actions` (`body_id`,`state`,`due_on`);--> statement-breakpoint
CREATE INDEX `governance_actions_meeting` ON `governance_actions` (`meeting_id`);