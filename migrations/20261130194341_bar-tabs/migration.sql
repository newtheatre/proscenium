CREATE TABLE `bar_sell_overrides` (
	`id` text PRIMARY KEY,
	`opening_id` text NOT NULL,
	`account_id` text NOT NULL,
	`allowed_by` text NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_bar_sell_overrides_opening_id_bar_openings_id_fk` FOREIGN KEY (`opening_id`) REFERENCES `bar_openings`(`id`),
	CONSTRAINT "bar_sell_overrides_not_self" CHECK("allowed_by" <> "account_id")
);
--> statement-breakpoint
CREATE TABLE `bar_tabs` (
	`id` text PRIMARY KEY,
	`kind` text NOT NULL,
	`realm` text NOT NULL,
	`outlet_id` text,
	`opening_id` text,
	`holder_name` text,
	`holder_account` text,
	`holder_email` text,
	`holder_email_digest` text,
	`receipt_sent_at` integer,
	`state` text NOT NULL,
	`limit_minor` integer,
	`total_minor` integer DEFAULT 0 NOT NULL,
	`currency` text NOT NULL,
	`intent_id` text,
	`part_id` text,
	`opened_by` text NOT NULL,
	`closed_by` text,
	`joined_to` text,
	`joined_by_merge` text,
	`write_off_reason_term` text,
	`opened_at` integer NOT NULL,
	`closed_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_bar_tabs_outlet_id_bar_outlets_id_fk` FOREIGN KEY (`outlet_id`) REFERENCES `bar_outlets`(`id`),
	CONSTRAINT `fk_bar_tabs_opening_id_bar_openings_id_fk` FOREIGN KEY (`opening_id`) REFERENCES `bar_openings`(`id`),
	CONSTRAINT `fk_bar_tabs_joined_to_bar_tabs_id_fk` FOREIGN KEY (`joined_to`) REFERENCES `bar_tabs`(`id`),
	CONSTRAINT `fk_bar_tabs_write_off_reason_term_core_terms_id_fk` FOREIGN KEY (`write_off_reason_term`) REFERENCES `core_terms`(`id`),
	CONSTRAINT "bar_tabs_kind" CHECK("kind" IN ('staff', 'floating')),
	CONSTRAINT "bar_tabs_state" CHECK("state" IN ('open', 'settling', 'settled', 'written_off', 'joined')),
	CONSTRAINT "bar_tabs_realm" CHECK(("kind" = 'staff' AND "realm" = 'members') OR ("kind" = 'floating' AND "realm" = 'audience')),
	CONSTRAINT "bar_tabs_place" CHECK(("kind" = 'floating') = ("outlet_id" IS NOT NULL AND "opening_id" IS NOT NULL)),
	CONSTRAINT "bar_tabs_staff_email" CHECK("kind" = 'floating' OR ("holder_email" IS NULL AND "holder_email_digest" IS NULL)),
	CONSTRAINT "bar_tabs_name" CHECK("holder_name" IS NULL OR length("holder_name") BETWEEN 1 AND 80),
	CONSTRAINT "bar_tabs_limit" CHECK("limit_minor" IS NULL OR "limit_minor" > 0),
	CONSTRAINT "bar_tabs_total" CHECK("total_minor" >= 0),
	CONSTRAINT "bar_tabs_joined" CHECK(("state" = 'joined') = ("joined_to" IS NOT NULL) AND ("joined_by_merge" IS NULL OR "state" = 'joined')),
	CONSTRAINT "bar_tabs_written_off" CHECK("state" <> 'written_off' OR ("write_off_reason_term" IS NOT NULL AND "closed_by" IS NOT NULL AND "closed_by" <> "opened_by" AND "closed_by" IS NOT "holder_account"))
);
--> statement-breakpoint
ALTER TABLE `bar_outlets` ADD `self_service` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `bar_outlets` ADD `sell_requirement` text;--> statement-breakpoint
ALTER TABLE `bar_sales` ADD `tab_id` text;--> statement-breakpoint
ALTER TABLE `bar_sales` ADD `self_served` integer DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX `bar_sales_tab` ON `bar_sales` (`tab_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `bar_sell_overrides_one` ON `bar_sell_overrides` (`opening_id`,`account_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `bar_tabs_one_staff` ON `bar_tabs` (`holder_account`) WHERE kind = 'staff' AND state IN ('open', 'settling');--> statement-breakpoint
CREATE UNIQUE INDEX `bar_tabs_one_name` ON `bar_tabs` (`outlet_id`,lower("holder_name")) WHERE kind = 'floating' AND state IN ('open', 'settling');--> statement-breakpoint
CREATE INDEX `bar_tabs_state` ON `bar_tabs` (`state`,`kind`);--> statement-breakpoint
CREATE INDEX `bar_tabs_opening` ON `bar_tabs` (`opening_id`);--> statement-breakpoint
CREATE INDEX `bar_tabs_digest` ON `bar_tabs` (`holder_email_digest`);--> statement-breakpoint
CREATE INDEX `bar_tabs_intent` ON `bar_tabs` (`intent_id`);--> statement-breakpoint
CREATE TRIGGER `bar_tabs_insert` BEFORE INSERT ON `bar_tabs` WHEN NEW.`state` <> 'open' OR NEW.`total_minor` <> 0 BEGIN SELECT RAISE(ABORT, 'bar: a bar tab starts open and empty'); END;
--> statement-breakpoint
CREATE TRIGGER `bar_tabs_life` BEFORE UPDATE ON `bar_tabs` WHEN NEW.`kind` IS NOT OLD.`kind` OR NEW.`realm` IS NOT OLD.`realm` OR NEW.`outlet_id` IS NOT OLD.`outlet_id` OR NEW.`opening_id` IS NOT OLD.`opening_id` OR NEW.`currency` IS NOT OLD.`currency` OR NEW.`opened_by` IS NOT OLD.`opened_by` OR NEW.`opened_at` IS NOT OLD.`opened_at` OR (OLD.`state` IN ('settled', 'written_off') AND NOT (NEW.`state` IS OLD.`state` AND NEW.`total_minor` IS OLD.`total_minor` AND NEW.`limit_minor` IS OLD.`limit_minor` AND NEW.`intent_id` IS OLD.`intent_id` AND NEW.`part_id` IS OLD.`part_id` AND NEW.`closed_by` IS OLD.`closed_by` AND NEW.`closed_at` IS OLD.`closed_at` AND NEW.`joined_to` IS OLD.`joined_to` AND NEW.`write_off_reason_term` IS OLD.`write_off_reason_term`)) OR (NEW.`state` <> OLD.`state` AND NOT ((OLD.`state` = 'open' AND NEW.`state` IN ('settling', 'written_off', 'joined')) OR (OLD.`state` = 'settling' AND NEW.`state` IN ('open', 'settled')) OR (OLD.`state` = 'joined' AND NEW.`state` IN ('open', 'settled', 'written_off')))) BEGIN SELECT RAISE(ABORT, 'bar: a bar tab moves only along its life cycle'); END;
--> statement-breakpoint
CREATE TRIGGER `bar_tabs_total_kept` BEFORE UPDATE OF `total_minor` ON `bar_tabs` WHEN NEW.`total_minor` <> (SELECT coalesce(sum(s.`total_minor`), 0) FROM `bar_sales` s WHERE s.`tab_id` = NEW.`id` AND s.`state` <> 'void') + (SELECT coalesce(sum(j.`total_minor`), 0) FROM `bar_tabs` j WHERE j.`joined_to` = NEW.`id`) BEGIN SELECT RAISE(ABORT, 'bar: a bar tab''s total is the sum of what is charged to it'); END;
--> statement-breakpoint
CREATE TRIGGER `bar_tabs_joined_total` AFTER UPDATE OF `joined_to` ON `bar_tabs` WHEN NEW.`joined_to` IS NOT OLD.`joined_to` BEGIN UPDATE `bar_tabs` SET `total_minor` = (SELECT coalesce(sum(s.`total_minor`), 0) FROM `bar_sales` s WHERE s.`tab_id` = `bar_tabs`.`id` AND s.`state` <> 'void') + (SELECT coalesce(sum(j.`total_minor`), 0) FROM `bar_tabs` j WHERE j.`joined_to` = `bar_tabs`.`id`) WHERE `id` IN (OLD.`joined_to`, NEW.`joined_to`) AND `state` IN ('open', 'settling'); END;
--> statement-breakpoint
CREATE TRIGGER `bar_sales_tab_total` AFTER UPDATE OF `state`, `tab_id` ON `bar_sales` WHEN NEW.`tab_id` IS NOT NULL BEGIN UPDATE `bar_tabs` SET `total_minor` = (SELECT coalesce(sum(s.`total_minor`), 0) FROM `bar_sales` s WHERE s.`tab_id` = NEW.`tab_id` AND s.`state` <> 'void') + (SELECT coalesce(sum(j.`total_minor`), 0) FROM `bar_tabs` j WHERE j.`joined_to` = NEW.`tab_id`) WHERE `id` = NEW.`tab_id` AND `state` IN ('open', 'settling'); END;
--> statement-breakpoint
CREATE TRIGGER `bar_sales_tab_charge` BEFORE UPDATE ON `bar_sales` WHEN NEW.`tab_id` IS NOT OLD.`tab_id` AND (OLD.`tab_id` IS NOT NULL OR OLD.`state` <> 'open' OR NEW.`state` <> 'awaiting_payment' OR NEW.`intent_id` IS NOT NULL OR NOT EXISTS (SELECT 1 FROM `bar_tabs` t WHERE t.`id` = NEW.`tab_id` AND t.`state` = 'open' AND (t.`limit_minor` IS NULL OR t.`total_minor` + NEW.`total_minor` <= t.`limit_minor`))) BEGIN SELECT RAISE(ABORT, 'bar: a sale is charged once, to an open tab, within its limit'); END;
--> statement-breakpoint
CREATE TRIGGER `bar_sales_tab_unpaid` BEFORE UPDATE ON `bar_sales` WHEN NEW.`tab_id` IS NOT NULL AND (NEW.`intent_id` IS NOT NULL OR NEW.`part_id` IS NOT NULL) BEGIN SELECT RAISE(ABORT, 'bar: a sale on a tab is paid by the tab'); END;
--> statement-breakpoint
CREATE TRIGGER `bar_sales_self_served` BEFORE UPDATE ON `bar_sales` WHEN (NEW.`self_served` IS NOT OLD.`self_served` AND OLD.`state` <> 'open') OR (NEW.`self_served` = 1 AND NEW.`state` <> 'open' AND NOT EXISTS (SELECT 1 FROM `bar_tabs` t JOIN `bar_openings` o ON o.`id` = NEW.`opening_id` JOIN `bar_outlets` u ON u.`id` = o.`outlet_id` WHERE t.`id` = NEW.`tab_id` AND t.`kind` = 'staff' AND t.`holder_account` = NEW.`sold_by` AND u.`self_service` = 1)) BEGIN SELECT RAISE(ABORT, 'bar: only a staff tab''s holder serves themselves, at a self-service outlet'); END;
--> statement-breakpoint
CREATE TRIGGER `bar_openings_floating_tabs` BEFORE UPDATE OF `state` ON `bar_openings` WHEN NEW.`state` = 'closed' AND EXISTS (SELECT 1 FROM `bar_tabs` WHERE `opening_id` = NEW.`id` AND `kind` = 'floating' AND `state` IN ('open', 'settling')) BEGIN SELECT RAISE(ABORT, 'bar: an outlet closes once its floating tabs are settled or written off'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `bar_sales_life`;
--> statement-breakpoint
CREATE TRIGGER `bar_sales_life` BEFORE UPDATE ON `bar_sales` WHEN (OLD.`state` IN ('paid', 'void') AND NOT (NEW.`state` IS OLD.`state` AND NEW.`total_minor` IS OLD.`total_minor` AND NEW.`intent_id` IS OLD.`intent_id` AND NEW.`paid_at` IS OLD.`paid_at` AND NEW.`tab_id` IS OLD.`tab_id`)) OR (NEW.`state` <> OLD.`state` AND NOT ((OLD.`state` = 'open' AND NEW.`state` IN ('awaiting_payment', 'void', 'paid')) OR (OLD.`state` = 'awaiting_payment' AND OLD.`tab_id` IS NULL AND NEW.`state` IN ('open', 'paid')) OR (OLD.`state` = 'awaiting_payment' AND NEW.`state` = 'void' AND EXISTS (SELECT 1 FROM `bar_tabs` t WHERE t.`id` = OLD.`tab_id` AND t.`state` = 'open')) OR (OLD.`state` = 'awaiting_payment' AND NEW.`state` = 'paid' AND EXISTS (SELECT 1 FROM `bar_tabs` t WHERE t.`id` = OLD.`tab_id` AND t.`state` IN ('settling', 'settled', 'joined'))))) OR (OLD.`state` = 'open' AND NEW.`state` IN ('awaiting_payment', 'paid') AND NOT EXISTS (SELECT 1 FROM `bar_sale_lines` WHERE `sale_id` = NEW.`id`)) OR (OLD.`state` <> 'open' AND NEW.`total_minor` <> OLD.`total_minor`) OR NEW.`opening_id` <> OLD.`opening_id` BEGIN SELECT RAISE(ABORT, 'bar: a bar sale moves only along its life cycle'); END;
