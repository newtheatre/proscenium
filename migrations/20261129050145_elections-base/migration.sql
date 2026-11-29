CREATE TABLE `elections_ballots` (
	`id` text PRIMARY KEY,
	`election_id` text NOT NULL,
	`contest_id` text NOT NULL,
	`choices` text NOT NULL,
	`source` text NOT NULL,
	`spoilt` integer DEFAULT false NOT NULL,
	`receipt_hash` text,
	CONSTRAINT `fk_elections_ballots_election_id_elections_elections_id_fk` FOREIGN KEY (`election_id`) REFERENCES `elections_elections`(`id`),
	CONSTRAINT `fk_elections_ballots_contest_id_elections_contests_id_fk` FOREIGN KEY (`contest_id`) REFERENCES `elections_contests`(`id`),
	CONSTRAINT "elections_ballots_source" CHECK("source" IN ('online', 'paper') AND ("spoilt" = 0 OR "source" = 'paper') AND ("receipt_hash" IS NULL OR "source" = 'online'))
) WITHOUT ROWID;
--> statement-breakpoint
CREATE TABLE `elections_contests` (
	`id` text PRIMARY KEY,
	`election_id` text NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`subject_ref` text,
	`motion_text` text,
	`seats` integer DEFAULT 1 NOT NULL,
	`method` text NOT NULL,
	`threshold` text,
	`voting` text DEFAULT 'ballot' NOT NULL,
	`include_ron` integer DEFAULT false NOT NULL,
	`candidate_refs` text DEFAULT '[]' NOT NULL,
	`proposers_needed` integer DEFAULT 0 NOT NULL,
	`seconders_needed` integer DEFAULT 0 NOT NULL,
	`term_from` text,
	`term_to` text,
	`speaking_minutes` integer,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`withdrawn_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_elections_contests_election_id_elections_elections_id_fk` FOREIGN KEY (`election_id`) REFERENCES `elections_elections`(`id`),
	CONSTRAINT "elections_contests_kind" CHECK("kind" IN ('seats', 'motion')),
	CONSTRAINT "elections_contests_title" CHECK(length("title") BETWEEN 1 AND 120),
	CONSTRAINT "elections_contests_motion" CHECK(("kind" = 'motion') = ("motion_text" IS NOT NULL) AND ("motion_text" IS NULL OR length("motion_text") BETWEEN 1 AND 5000)),
	CONSTRAINT "elections_contests_seats" CHECK("seats" BETWEEN 1 AND 50 AND ("kind" = 'seats' OR "seats" = 1)),
	CONSTRAINT "elections_contests_threshold" CHECK(("kind" = 'motion') = ("threshold" IS NOT NULL) AND ("threshold" IS NULL OR "threshold" IN ('majority', 'two-thirds', 'three-quarters'))),
	CONSTRAINT "elections_contests_voting" CHECK("voting" IN ('ballot', 'show-of-hands') AND ("voting" = 'ballot' OR "kind" = 'motion')),
	CONSTRAINT "elections_contests_ron" CHECK("kind" = 'seats' OR "include_ron" = 0),
	CONSTRAINT "elections_contests_refs" CHECK(json_array_length("candidate_refs") <= 20),
	CONSTRAINT "elections_contests_supporters" CHECK("proposers_needed" BETWEEN 0 AND 10 AND "seconders_needed" BETWEEN 0 AND 10),
	CONSTRAINT "elections_contests_term" CHECK(("term_from" IS NULL OR "term_from" GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]') AND ("term_to" IS NULL OR ("term_to" GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]' AND ("term_from" IS NULL OR "term_from" <= "term_to")))),
	CONSTRAINT "elections_contests_speaking" CHECK("speaking_minutes" IS NULL OR "speaking_minutes" BETWEEN 1 AND 60)
);
--> statement-breakpoint
CREATE TABLE `elections_counts` (
	`id` text PRIMARY KEY,
	`contest_id` text NOT NULL,
	`method` text NOT NULL,
	`method_version` text NOT NULL,
	`ballot_digest` text NOT NULL,
	`ballots` integer NOT NULL,
	`blank` integer NOT NULL,
	`invalid` integer NOT NULL,
	`quota` integer,
	`stages` text NOT NULL,
	`outcome` text NOT NULL,
	`run_by` text NOT NULL,
	`recount_of` text,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_elections_counts_contest_id_elections_contests_id_fk` FOREIGN KEY (`contest_id`) REFERENCES `elections_contests`(`id`),
	CONSTRAINT `fk_elections_counts_recount_of_elections_counts_id_fk` FOREIGN KEY (`recount_of`) REFERENCES `elections_counts`(`id`)
);
--> statement-breakpoint
CREATE TABLE `elections_elections` (
	`id` text PRIMARY KEY,
	`title` text NOT NULL,
	`notice` text,
	`state` text DEFAULT 'draft' NOT NULL,
	`electorate_refs` text NOT NULL,
	`notice_at` integer,
	`nominations_open_at` integer,
	`nominations_close_at` integer,
	`voting_opens_at` integer NOT NULL,
	`voting_closes_at` integer NOT NULL,
	`meeting_at` integer,
	`meeting_venue_id` text,
	`quorum_kind` text DEFAULT 'none' NOT NULL,
	`quorum_value` integer,
	`receipts` integer NOT NULL,
	`results_audience` text NOT NULL,
	`challenge_for_seconds` integer NOT NULL,
	`cancelled_reason` text,
	`paper_entry_done_at` integer,
	`eligible_at_close` integer,
	`created_by` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_elections_elections_meeting_venue_id_core_venues_id_fk` FOREIGN KEY (`meeting_venue_id`) REFERENCES `core_venues`(`id`),
	CONSTRAINT "elections_elections_state_known" CHECK("state" IN ('draft', 'scheduled', 'nominations', 'candidates', 'voting', 'closed', 'declared', 'final', 'cancelled')),
	CONSTRAINT "elections_elections_title" CHECK(length("title") BETWEEN 1 AND 120),
	CONSTRAINT "elections_elections_notice" CHECK("notice" IS NULL OR length("notice") <= 5000),
	CONSTRAINT "elections_elections_refs" CHECK(json_array_length("electorate_refs") BETWEEN 1 AND 20),
	CONSTRAINT "elections_elections_nominations" CHECK(("nominations_open_at" IS NULL) = ("nominations_close_at" IS NULL) AND ("nominations_close_at" IS NULL OR ("nominations_open_at" < "nominations_close_at" AND "nominations_close_at" <= "voting_opens_at"))),
	CONSTRAINT "elections_elections_voting" CHECK("voting_opens_at" < "voting_closes_at"),
	CONSTRAINT "elections_elections_meeting" CHECK("meeting_at" IS NULL OR "meeting_at" BETWEEN "voting_opens_at" AND "voting_closes_at"),
	CONSTRAINT "elections_elections_quorum" CHECK("quorum_kind" IN ('none', 'count', 'share') AND (("quorum_kind" = 'none') = ("quorum_value" IS NULL)) AND ("quorum_value" IS NULL OR "quorum_value" >= 1) AND ("quorum_kind" <> 'share' OR "quorum_value" <= 10000)),
	CONSTRAINT "elections_elections_audience" CHECK("results_audience" IN ('members', 'public')),
	CONSTRAINT "elections_elections_challenge" CHECK("challenge_for_seconds" >= 0),
	CONSTRAINT "elections_elections_cancelled" CHECK(("state" = 'cancelled') = ("cancelled_reason" IS NOT NULL) AND ("cancelled_reason" IS NULL OR length("cancelled_reason") BETWEEN 1 AND 500)),
	CONSTRAINT "elections_elections_eligible" CHECK("eligible_at_close" IS NULL OR "eligible_at_close" >= 0)
);
--> statement-breakpoint
CREATE TABLE `elections_log` (
	`id` text PRIMARY KEY,
	`election_id` text NOT NULL,
	`action` text NOT NULL,
	`figures` text DEFAULT '{}' NOT NULL,
	`actor_role` text,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_elections_log_election_id_elections_elections_id_fk` FOREIGN KEY (`election_id`) REFERENCES `elections_elections`(`id`),
	CONSTRAINT "elections_log_action" CHECK("action" IN ('notice-published', 'nominations-opened', 'nominations-closed', 'eligible-counted', 'voter-added', 'voter-struck-off', 'voting-opened', 'voting-extended', 'voting-closed', 'counted', 'tie-drawn', 'declared', 'challenged', 'made-final', 'voided', 'cancelled', 'official-appointed', 'official-stood-down', 'changed', 'contest-withdrawn', 'accounts-merged', 'nomination-decided', 'paper-entry-finished', 'tally-recorded', 'challenge-dismissed', 'applied', 'ballots-pruned')),
	CONSTRAINT "elections_log_role" CHECK("actor_role" IS NULL OR "actor_role" IN ('returning-officer', 'deputy', 'scrutineer', 'teller', 'system'))
);
--> statement-breakpoint
CREATE TABLE `elections_nominations` (
	`id` text PRIMARY KEY,
	`contest_id` text NOT NULL,
	`account_id` text NOT NULL,
	`ballot_name` text NOT NULL,
	`manifesto` text,
	`nominated_by` text,
	`state` text NOT NULL,
	`decided_by` text,
	`rejection_reason` text,
	`submitted_at` integer,
	`withdrawn_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_elections_nominations_contest_id_elections_contests_id_fk` FOREIGN KEY (`contest_id`) REFERENCES `elections_contests`(`id`),
	CONSTRAINT "elections_nominations_state" CHECK("state" IN ('draft', 'awaiting-acceptance', 'awaiting-support', 'submitted', 'valid', 'rejected', 'withdrawn')),
	CONSTRAINT "elections_nominations_name" CHECK(length("ballot_name") BETWEEN 1 AND 80),
	CONSTRAINT "elections_nominations_rejected" CHECK("state" <> 'rejected' OR "rejection_reason" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE `elections_officials` (
	`id` text PRIMARY KEY,
	`election_id` text NOT NULL,
	`account_id` text NOT NULL,
	`role` text NOT NULL,
	`appointed_by` text NOT NULL,
	`ended_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_elections_officials_election_id_elections_elections_id_fk` FOREIGN KEY (`election_id`) REFERENCES `elections_elections`(`id`),
	CONSTRAINT "elections_officials_role" CHECK("role" IN ('returning-officer', 'deputy', 'scrutineer', 'teller'))
);
--> statement-breakpoint
CREATE TABLE `elections_register` (
	`id` text PRIMARY KEY,
	`election_id` text NOT NULL,
	`account_id` text NOT NULL,
	`voted` integer DEFAULT false NOT NULL,
	`channel` text,
	`added_by` text,
	`removed` integer DEFAULT false NOT NULL,
	CONSTRAINT `fk_elections_register_election_id_elections_elections_id_fk` FOREIGN KEY (`election_id`) REFERENCES `elections_elections`(`id`),
	CONSTRAINT "elections_register_channel" CHECK(("voted" = 1) = ("channel" IS NOT NULL) AND ("channel" IS NULL OR "channel" IN ('online', 'in-person'))),
	CONSTRAINT "elections_register_struck" CHECK(NOT ("voted" = 1 AND "removed" = 1))
);
--> statement-breakpoint
CREATE TABLE `elections_results` (
	`id` text PRIMARY KEY,
	`contest_id` text NOT NULL,
	`count_id` text,
	`state` text DEFAULT 'provisional' NOT NULL,
	`elected` text NOT NULL,
	`unfilled` integer NOT NULL,
	`carried` integer,
	`quorate` integer NOT NULL,
	`turnout` integer NOT NULL,
	`challenges_open` integer DEFAULT 0 NOT NULL,
	`declared_at` integer,
	`final_at` integer,
	`void_at` integer,
	`void_reason` text,
	`applied` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_elections_results_contest_id_elections_contests_id_fk` FOREIGN KEY (`contest_id`) REFERENCES `elections_contests`(`id`),
	CONSTRAINT `fk_elections_results_count_id_elections_counts_id_fk` FOREIGN KEY (`count_id`) REFERENCES `elections_counts`(`id`),
	CONSTRAINT "elections_results_state" CHECK("state" IN ('provisional', 'final', 'void')),
	CONSTRAINT "elections_results_void" CHECK(("state" = 'void') = ("void_reason" IS NOT NULL) AND ("void_reason" IS NULL OR length("void_reason") BETWEEN 1 AND 500)),
	CONSTRAINT "elections_results_figures" CHECK("unfilled" >= 0 AND "turnout" >= 0 AND "challenges_open" >= 0)
);
--> statement-breakpoint
CREATE TABLE `elections_supporters` (
	`id` text PRIMARY KEY,
	`nomination_id` text NOT NULL,
	`account_id` text NOT NULL,
	`kind` text NOT NULL,
	`state` text DEFAULT 'requested' NOT NULL,
	`answered_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_elections_supporters_nomination_id_elections_nominations_id_fk` FOREIGN KEY (`nomination_id`) REFERENCES `elections_nominations`(`id`),
	CONSTRAINT "elections_supporters_kind" CHECK("kind" IN ('proposer', 'seconder')),
	CONSTRAINT "elections_supporters_state" CHECK("state" IN ('requested', 'confirmed', 'declined'))
);
--> statement-breakpoint
CREATE TABLE `elections_tallies` (
	`id` text PRIMARY KEY,
	`contest_id` text NOT NULL,
	`for` integer NOT NULL,
	`against` integer NOT NULL,
	`abstain` integer NOT NULL,
	`entered_by` text NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_elections_tallies_contest_id_elections_contests_id_fk` FOREIGN KEY (`contest_id`) REFERENCES `elections_contests`(`id`),
	CONSTRAINT "elections_tallies_figures" CHECK("for" >= 0 AND "against" >= 0 AND "abstain" >= 0)
);
--> statement-breakpoint
CREATE TABLE `elections_tie_draws` (
	`id` text PRIMARY KEY,
	`contest_id` text NOT NULL,
	`stage` integer NOT NULL,
	`among` text NOT NULL,
	`chosen` text NOT NULL,
	`how` text NOT NULL,
	`recorded_by` text NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_elections_tie_draws_contest_id_elections_contests_id_fk` FOREIGN KEY (`contest_id`) REFERENCES `elections_contests`(`id`),
	CONSTRAINT "elections_tie_draws_among" CHECK(json_array_length("among") >= 2 AND "how" IN ('app', 'room'))
);
--> statement-breakpoint
CREATE INDEX `elections_ballots_contest` ON `elections_ballots` (`contest_id`);--> statement-breakpoint
CREATE INDEX `elections_ballots_receipt` ON `elections_ballots` (`receipt_hash`);--> statement-breakpoint
CREATE INDEX `elections_contests_election` ON `elections_contests` (`election_id`,`sort_order`);--> statement-breakpoint
CREATE INDEX `elections_counts_contest` ON `elections_counts` (`contest_id`);--> statement-breakpoint
CREATE INDEX `elections_elections_state` ON `elections_elections` (`state`,`voting_opens_at`);--> statement-breakpoint
CREATE INDEX `elections_log_election` ON `elections_log` (`election_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `elections_nominations_contest` ON `elections_nominations` (`contest_id`,`state`);--> statement-breakpoint
CREATE INDEX `elections_nominations_account` ON `elections_nominations` (`account_id`);--> statement-breakpoint
CREATE INDEX `elections_officials_election` ON `elections_officials` (`election_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `elections_officials_one_returning` ON `elections_officials` (`election_id`) WHERE role = 'returning-officer' AND ended_at IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `elections_register_voter` ON `elections_register` (`election_id`,`account_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `elections_results_live` ON `elections_results` (`contest_id`) WHERE state <> 'void';--> statement-breakpoint
CREATE INDEX `elections_supporters_nomination` ON `elections_supporters` (`nomination_id`);--> statement-breakpoint
CREATE INDEX `elections_supporters_account` ON `elections_supporters` (`account_id`);--> statement-breakpoint
CREATE INDEX `elections_tallies_contest` ON `elections_tallies` (`contest_id`);--> statement-breakpoint
CREATE INDEX `elections_tie_draws_contest` ON `elections_tie_draws` (`contest_id`);
--> statement-breakpoint
DROP TRIGGER IF EXISTS `elections_counts_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `elections_counts_append_only_delete` BEFORE DELETE ON `elections_counts` BEGIN SELECT RAISE(ABORT, 'append-only: elections_counts'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `elections_counts_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `elections_counts_append_only_update` BEFORE UPDATE ON `elections_counts` WHEN NOT (NEW.`id` IS OLD.`id` AND NEW.`contest_id` IS OLD.`contest_id` AND NEW.`method` IS OLD.`method` AND NEW.`method_version` IS OLD.`method_version` AND NEW.`ballot_digest` IS OLD.`ballot_digest` AND NEW.`ballots` IS OLD.`ballots` AND NEW.`blank` IS OLD.`blank` AND NEW.`invalid` IS OLD.`invalid` AND NEW.`quota` IS OLD.`quota` AND NEW.`stages` IS OLD.`stages` AND NEW.`outcome` IS OLD.`outcome` AND NEW.`run_by` IS OLD.`run_by` AND NEW.`recount_of` IS OLD.`recount_of` AND NEW.`created_at` IS OLD.`created_at`) BEGIN SELECT RAISE(ABORT, 'append-only: elections_counts'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `elections_tie_draws_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `elections_tie_draws_append_only_delete` BEFORE DELETE ON `elections_tie_draws` BEGIN SELECT RAISE(ABORT, 'append-only: elections_tie_draws'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `elections_tie_draws_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `elections_tie_draws_append_only_update` BEFORE UPDATE ON `elections_tie_draws` WHEN NOT (NEW.`id` IS OLD.`id` AND NEW.`contest_id` IS OLD.`contest_id` AND NEW.`stage` IS OLD.`stage` AND NEW.`among` IS OLD.`among` AND NEW.`chosen` IS OLD.`chosen` AND NEW.`how` IS OLD.`how` AND NEW.`recorded_by` IS OLD.`recorded_by` AND NEW.`created_at` IS OLD.`created_at`) BEGIN SELECT RAISE(ABORT, 'append-only: elections_tie_draws'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `elections_tallies_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `elections_tallies_append_only_delete` BEFORE DELETE ON `elections_tallies` BEGIN SELECT RAISE(ABORT, 'append-only: elections_tallies'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `elections_tallies_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `elections_tallies_append_only_update` BEFORE UPDATE ON `elections_tallies` WHEN NOT (NEW.`id` IS OLD.`id` AND NEW.`contest_id` IS OLD.`contest_id` AND NEW.`for` IS OLD.`for` AND NEW.`against` IS OLD.`against` AND NEW.`abstain` IS OLD.`abstain` AND NEW.`entered_by` IS OLD.`entered_by` AND NEW.`created_at` IS OLD.`created_at`) BEGIN SELECT RAISE(ABORT, 'append-only: elections_tallies'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `elections_log_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `elections_log_append_only_delete` BEFORE DELETE ON `elections_log` BEGIN SELECT RAISE(ABORT, 'append-only: elections_log'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `elections_log_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `elections_log_append_only_update` BEFORE UPDATE ON `elections_log` WHEN NOT (NEW.`id` IS OLD.`id` AND NEW.`election_id` IS OLD.`election_id` AND NEW.`action` IS OLD.`action` AND NEW.`figures` IS OLD.`figures` AND NEW.`actor_role` IS OLD.`actor_role` AND NEW.`created_at` IS OLD.`created_at`) BEGIN SELECT RAISE(ABORT, 'append-only: elections_log'); END;
