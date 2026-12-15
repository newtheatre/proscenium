CREATE TABLE `communications_campaign_recipients` (
	`id` text PRIMARY KEY,
	`campaign_id` text NOT NULL,
	`account_id` text,
	`email` text,
	`locale` text NOT NULL,
	`side` text NOT NULL,
	`state` text NOT NULL,
	`reason` text,
	`tranche_no` integer NOT NULL,
	`handed_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_communications_campaign_recipients_campaign_id_communications_campaigns_id_fk` FOREIGN KEY (`campaign_id`) REFERENCES `communications_campaigns`(`id`),
	CONSTRAINT "communications_campaign_recipients_side" CHECK("side" IN ('audience', 'members')),
	CONSTRAINT "communications_campaign_recipients_state" CHECK("state" IN ('pending', 'handed', 'excluded')),
	CONSTRAINT "communications_campaign_recipients_reason" CHECK("reason" IS NULL OR "reason" IN ('left-list', 'topic-off', 'unreachable', 'duplicate', 'cancelled'))
);
--> statement-breakpoint
CREATE TABLE `communications_campaigns` (
	`id` text PRIMARY KEY,
	`kind` text NOT NULL,
	`side` text NOT NULL,
	`name` text NOT NULL,
	`list_id` text,
	`audience` text,
	`about_type` text,
	`about_id` text,
	`reason` text,
	`subject` text,
	`preheader` text,
	`body` text,
	`channels` text NOT NULL,
	`sender_key` text,
	`state` text DEFAULT 'draft' NOT NULL,
	`scheduled_for` integer,
	`created_by` text,
	`approved_by` text,
	`sent_by` text,
	`started_at` integer,
	`finished_at` integer,
	`recipients_total` integer DEFAULT 0 NOT NULL,
	`handed_count` integer DEFAULT 0 NOT NULL,
	`excluded_count` integer DEFAULT 0 NOT NULL,
	`result` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_communications_campaigns_list_id_communications_lists_id_fk` FOREIGN KEY (`list_id`) REFERENCES `communications_lists`(`id`),
	CONSTRAINT "communications_campaigns_kind" CHECK("kind" IN ('mailing', 'notice')),
	CONSTRAINT "communications_campaigns_side" CHECK("side" IN ('audience', 'members')),
	CONSTRAINT "communications_campaigns_state_values" CHECK("state" IN ('draft', 'in-review', 'scheduled', 'preparing', 'sending', 'paused', 'sent', 'cancelled')),
	CONSTRAINT "communications_campaigns_name" CHECK(length("name") BETWEEN 1 AND 120),
	CONSTRAINT "communications_campaigns_subject" CHECK("subject" IS NULL OR length("subject") <= 150),
	CONSTRAINT "communications_campaigns_preheader" CHECK("preheader" IS NULL OR length("preheader") <= 150),
	CONSTRAINT "communications_campaigns_mailing_list" CHECK("kind" = 'notice' OR "list_id" IS NOT NULL),
	CONSTRAINT "communications_campaigns_notice_reason" CHECK("kind" = 'mailing' OR "reason" IN ('change', 'access', 'safety', 'schedule', 'other')),
	CONSTRAINT "communications_campaigns_subject_to_leave_draft" CHECK("state" = 'draft' OR "subject" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE `communications_consent_records` (
	`id` text PRIMARY KEY,
	`list_id` text NOT NULL,
	`account_id` text,
	`email` text,
	`side` text NOT NULL,
	`action` text NOT NULL,
	`source` text NOT NULL,
	`wording_id` text,
	`origin_type` text,
	`origin_id` text,
	`actor_id` text,
	`statement` text,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_communications_consent_records_list_id_communications_lists_id_fk` FOREIGN KEY (`list_id`) REFERENCES `communications_lists`(`id`),
	CONSTRAINT `fk_communications_consent_records_wording_id_communications_consent_wordings_id_fk` FOREIGN KEY (`wording_id`) REFERENCES `communications_consent_wordings`(`id`),
	CONSTRAINT "communications_consent_records_side" CHECK("side" IN ('audience', 'members')),
	CONSTRAINT "communications_consent_records_action" CHECK("action" IN ('requested', 'granted', 'withdrawn', 'expired')),
	CONSTRAINT "communications_consent_records_source" CHECK("source" IN ('signup', 'checkout', 'account', 'form', 'staff', 'import', 'link', 'mail-client', 'topic-off', 'merge', 'merge-undo', 'complaint')),
	CONSTRAINT "communications_consent_records_statement" CHECK("statement" IS NULL OR length("statement") <= 500)
);
--> statement-breakpoint
CREATE TABLE `communications_consent_wordings` (
	`id` text PRIMARY KEY,
	`list_id` text NOT NULL,
	`locale` text NOT NULL,
	`version` integer NOT NULL,
	`text` text NOT NULL,
	`published_by` text,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_communications_consent_wordings_list_id_communications_lists_id_fk` FOREIGN KEY (`list_id`) REFERENCES `communications_lists`(`id`),
	CONSTRAINT "communications_consent_wordings_version_positive" CHECK("version" > 0),
	CONSTRAINT "communications_consent_wordings_text" CHECK(length("text") BETWEEN 1 AND 400)
);
--> statement-breakpoint
CREATE TABLE `communications_lists` (
	`id` text PRIMARY KEY,
	`key` text NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`side` text NOT NULL,
	`join_mode` text NOT NULL,
	`source_key` text,
	`source_params` text,
	`basis` text NOT NULL,
	`double_opt_in` integer,
	`offer_at_signup` integer DEFAULT false NOT NULL,
	`offer_at_checkout` integer DEFAULT false NOT NULL,
	`sender_key` text,
	`state` text DEFAULT 'active' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "communications_lists_key_shape" CHECK("key" GLOB '[a-z]*' AND "key" NOT GLOB '*[^a-z0-9-]*' AND "key" NOT GLOB '*--*' AND "key" NOT GLOB '*-'),
	CONSTRAINT "communications_lists_name" CHECK(length("name") BETWEEN 1 AND 80),
	CONSTRAINT "communications_lists_description" CHECK("description" IS NULL OR length("description") <= 300),
	CONSTRAINT "communications_lists_side" CHECK("side" IN ('audience', 'members')),
	CONSTRAINT "communications_lists_join_mode" CHECK("join_mode" IN ('open', 'staff-only', 'automatic')),
	CONSTRAINT "communications_lists_basis" CHECK("basis" IN ('consent', 'existing-customer', 'membership')),
	CONSTRAINT "communications_lists_state" CHECK("state" IN ('active', 'archived')),
	CONSTRAINT "communications_lists_source" CHECK(("join_mode" = 'automatic') = ("source_key" IS NOT NULL)),
	CONSTRAINT "communications_lists_basis_rule" CHECK("basis" = 'consent' OR "side" = 'members' OR "join_mode" = 'automatic')
);
--> statement-breakpoint
CREATE TABLE `communications_subscriptions` (
	`id` text PRIMARY KEY,
	`list_id` text NOT NULL,
	`account_id` text,
	`email` text,
	`locale` text NOT NULL,
	`side` text NOT NULL,
	`state` text NOT NULL,
	`source` text NOT NULL,
	`confirm_token_hash` text,
	`confirm_expires_at` integer,
	`preferences_token_hash` text,
	`preferences_expires_at` integer,
	`subscribed_at` integer,
	`unsubscribed_at` integer,
	`unsubscribe_reason` text,
	`set_aside_account_id` text,
	`set_aside_merge_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_communications_subscriptions_list_id_communications_lists_id_fk` FOREIGN KEY (`list_id`) REFERENCES `communications_lists`(`id`),
	CONSTRAINT "communications_subscriptions_one_subject" CHECK(("account_id" IS NOT NULL) + ("email" IS NOT NULL) + ("set_aside_account_id" IS NOT NULL) = 1),
	CONSTRAINT "communications_subscriptions_set_aside" CHECK(("set_aside_account_id" IS NULL) = ("set_aside_merge_id" IS NULL)),
	CONSTRAINT "communications_subscriptions_side" CHECK("side" IN ('audience', 'members')),
	CONSTRAINT "communications_subscriptions_state_values" CHECK("state" IN ('pending', 'subscribed', 'unsubscribed')),
	CONSTRAINT "communications_subscriptions_source" CHECK("source" IN ('signup', 'checkout', 'account', 'form', 'staff', 'import')),
	CONSTRAINT "communications_subscriptions_reason" CHECK("unsubscribe_reason" IS NULL OR "unsubscribe_reason" IN ('link', 'mail-client', 'account', 'staff', 'topic-off', 'complaint')),
	CONSTRAINT "communications_subscriptions_preferences_pair" CHECK(("preferences_token_hash" IS NULL) = ("preferences_expires_at" IS NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `communications_campaign_recipients_account` ON `communications_campaign_recipients` (`campaign_id`,`account_id`) WHERE "communications_campaign_recipients"."account_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `communications_campaign_recipients_email` ON `communications_campaign_recipients` (`campaign_id`,`email`) WHERE "communications_campaign_recipients"."email" IS NOT NULL;--> statement-breakpoint
CREATE INDEX `communications_campaign_recipients_tranche` ON `communications_campaign_recipients` (`campaign_id`,`state`,`tranche_no`);--> statement-breakpoint
CREATE INDEX `communications_campaigns_state` ON `communications_campaigns` (`state`,`scheduled_for`);--> statement-breakpoint
CREATE INDEX `communications_campaigns_about` ON `communications_campaigns` (`about_type`,`about_id`);--> statement-breakpoint
CREATE INDEX `communications_consent_records_account` ON `communications_consent_records` (`account_id`,`list_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `communications_consent_records_list` ON `communications_consent_records` (`list_id`,`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `communications_consent_wordings_version` ON `communications_consent_wordings` (`list_id`,`locale`,`version`);--> statement-breakpoint
CREATE UNIQUE INDEX `communications_lists_key` ON `communications_lists` (`key`);--> statement-breakpoint
CREATE UNIQUE INDEX `communications_subscriptions_account` ON `communications_subscriptions` (`list_id`,`account_id`) WHERE "communications_subscriptions"."account_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `communications_subscriptions_email` ON `communications_subscriptions` (`list_id`,`email`) WHERE "communications_subscriptions"."email" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `communications_subscriptions_confirm` ON `communications_subscriptions` (`confirm_token_hash`) WHERE "communications_subscriptions"."confirm_token_hash" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `communications_subscriptions_preferences` ON `communications_subscriptions` (`preferences_token_hash`) WHERE "communications_subscriptions"."preferences_token_hash" IS NOT NULL;--> statement-breakpoint
CREATE INDEX `communications_subscriptions_state` ON `communications_subscriptions` (`list_id`,`state`);
--> statement-breakpoint
DROP TRIGGER IF EXISTS `communications_consent_wordings_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `communications_consent_wordings_append_only_delete` BEFORE DELETE ON `communications_consent_wordings` BEGIN SELECT RAISE(ABORT, 'append-only: communications_consent_wordings'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `communications_consent_wordings_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `communications_consent_wordings_append_only_update` BEFORE UPDATE ON `communications_consent_wordings` WHEN NOT (NEW.`id` IS OLD.`id` AND NEW.`list_id` IS OLD.`list_id` AND NEW.`locale` IS OLD.`locale` AND NEW.`version` IS OLD.`version` AND NEW.`text` IS OLD.`text` AND NEW.`published_by` IS OLD.`published_by` AND NEW.`created_at` IS OLD.`created_at`) BEGIN SELECT RAISE(ABORT, 'append-only: communications_consent_wordings'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `communications_consent_records_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `communications_consent_records_append_only_delete` BEFORE DELETE ON `communications_consent_records` BEGIN SELECT RAISE(ABORT, 'append-only: communications_consent_records'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `communications_consent_records_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `communications_consent_records_append_only_update` BEFORE UPDATE ON `communications_consent_records` WHEN NOT (NEW.`id` IS OLD.`id` AND NEW.`list_id` IS OLD.`list_id` AND NEW.`account_id` IS OLD.`account_id` AND (NEW.`email` IS OLD.`email` OR NEW.`email` IS NULL) AND NEW.`side` IS OLD.`side` AND NEW.`action` IS OLD.`action` AND NEW.`source` IS OLD.`source` AND NEW.`wording_id` IS OLD.`wording_id` AND NEW.`origin_type` IS OLD.`origin_type` AND NEW.`origin_id` IS OLD.`origin_id` AND NEW.`actor_id` IS OLD.`actor_id` AND (NEW.`statement` IS OLD.`statement` OR NEW.`statement` IS '[removed]') AND NEW.`created_at` IS OLD.`created_at`) BEGIN SELECT RAISE(ABORT, 'append-only: communications_consent_records'); END;
