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
CREATE TABLE `governance_bodies` (
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`description` text,
	`quorum` integer,
	`minutes_post_id` text,
	`listed` integer DEFAULT true NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`archived_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "governance_bodies_name_length" CHECK(length("name") BETWEEN 1 AND 60),
	CONSTRAINT "governance_bodies_description" CHECK("description" IS NULL OR length("description") <= 500)
);
--> statement-breakpoint
CREATE TABLE `governance_document_versions` (
	`id` text PRIMARY KEY,
	`document_id` text NOT NULL,
	`number` integer NOT NULL,
	`file_id` text,
	`policy_version_id` text,
	`change_note` text,
	`uploaded_by` text,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_governance_document_versions_document_id_governance_documents_id_fk` FOREIGN KEY (`document_id`) REFERENCES `governance_documents`(`id`),
	CONSTRAINT `fk_governance_document_versions_file_id_core_files_id_fk` FOREIGN KEY (`file_id`) REFERENCES `core_files`(`id`),
	CONSTRAINT `fk_governance_document_versions_policy_version_id_core_policy_versions_id_fk` FOREIGN KEY (`policy_version_id`) REFERENCES `core_policy_versions`(`id`),
	CONSTRAINT "governance_document_versions_from_one" CHECK("number" >= 1),
	CONSTRAINT "governance_document_versions_content" CHECK(("file_id" IS NULL) <> ("policy_version_id" IS NULL)),
	CONSTRAINT "governance_document_versions_note" CHECK("change_note" IS NULL OR length("change_note") <= 500)
);
--> statement-breakpoint
CREATE TABLE `governance_documents` (
	`id` text PRIMARY KEY,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`summary` text,
	`record_type` text,
	`record_id` text,
	`owner_post_id` text,
	`owner_account_id` text,
	`review_every_days` integer,
	`next_review_on` text,
	`visibility` text DEFAULT 'staff' NOT NULL,
	`policy_id` text,
	`review_warned_for` text,
	`lapse_announced_for` text,
	`retired_at` integer,
	`retired_by` text,
	`created_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_governance_documents_owner_post_id_governance_posts_id_fk` FOREIGN KEY (`owner_post_id`) REFERENCES `governance_posts`(`id`),
	CONSTRAINT "governance_documents_one_owner" CHECK(("owner_post_id" IS NULL) <> ("owner_account_id" IS NULL)),
	CONSTRAINT "governance_documents_record_pair" CHECK(("record_type" IS NULL) = ("record_id" IS NULL)),
	CONSTRAINT "governance_documents_title" CHECK(length("title") BETWEEN 1 AND 120),
	CONSTRAINT "governance_documents_summary" CHECK("summary" IS NULL OR length("summary") <= 500),
	CONSTRAINT "governance_documents_review_days" CHECK("review_every_days" IS NULL OR "review_every_days" BETWEEN 1 AND 3650),
	CONSTRAINT "governance_documents_visibility" CHECK("visibility" IN ('staff', 'members', 'public')),
	CONSTRAINT "governance_documents_review_day" CHECK("next_review_on" IS NULL OR "next_review_on" GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]')
);
--> statement-breakpoint
CREATE TABLE `governance_feedback` (
	`id` text PRIMARY KEY,
	`reporter_id` text NOT NULL,
	`kind` text NOT NULL,
	`body` text NOT NULL,
	`page_path` text NOT NULL,
	`shell` text NOT NULL,
	`module` text,
	`user_agent` text,
	`recent_failures` text DEFAULT '[]',
	`state` text DEFAULT 'new' NOT NULL,
	`forwarded_ref` text,
	`triage_note` text,
	`handled_by` text,
	`handled_at` integer,
	`send_words_upstream` integer DEFAULT false NOT NULL,
	`upstream_state` text DEFAULT 'not_sent' NOT NULL,
	`upstream_ref` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "governance_feedback_handled" CHECK(("state" = 'new') = ("handled_at" IS NULL)),
	CONSTRAINT "governance_feedback_kind" CHECK("kind" IN ('bug', 'idea')),
	CONSTRAINT "governance_feedback_shell" CHECK("shell" IN ('console', 'live', 'members')),
	CONSTRAINT "governance_feedback_state_list" CHECK("state" IN ('new', 'acknowledged', 'forwarded', 'done', 'dismissed')),
	CONSTRAINT "governance_feedback_upstream" CHECK("upstream_state" IN ('not_sent', 'queued', 'sent', 'failed')),
	CONSTRAINT "governance_feedback_body" CHECK(length("body") BETWEEN 1 AND 4000),
	CONSTRAINT "governance_feedback_path" CHECK(length("page_path") BETWEEN 1 AND 500),
	CONSTRAINT "governance_feedback_agent" CHECK("user_agent" IS NULL OR length("user_agent") <= 400),
	CONSTRAINT "governance_feedback_ref" CHECK("forwarded_ref" IS NULL OR length("forwarded_ref") <= 500),
	CONSTRAINT "governance_feedback_note" CHECK("triage_note" IS NULL OR length("triage_note") <= 1000)
);
--> statement-breakpoint
CREATE TABLE `governance_handover_items` (
	`id` text PRIMARY KEY,
	`pack_id` text NOT NULL,
	`text` text NOT NULL,
	`done_at` integer,
	`done_by` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_governance_handover_items_pack_id_governance_handover_packs_id_fk` FOREIGN KEY (`pack_id`) REFERENCES `governance_handover_packs`(`id`),
	CONSTRAINT "governance_handover_items_text" CHECK(length("text") BETWEEN 1 AND 200)
);
--> statement-breakpoint
CREATE TABLE `governance_handover_notes` (
	`id` text PRIMARY KEY,
	`pack_id` text NOT NULL,
	`heading` text NOT NULL,
	`body` text NOT NULL,
	`author_id` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_governance_handover_notes_pack_id_governance_handover_packs_id_fk` FOREIGN KEY (`pack_id`) REFERENCES `governance_handover_packs`(`id`),
	CONSTRAINT "governance_handover_notes_heading" CHECK(length("heading") BETWEEN 1 AND 100),
	CONSTRAINT "governance_handover_notes_body" CHECK(length("body") BETWEEN 1 AND 20000)
);
--> statement-breakpoint
CREATE TABLE `governance_handover_packs` (
	`id` text PRIMARY KEY,
	`post_id` text NOT NULL,
	`year_from` text NOT NULL,
	`term_id` text,
	`outgoing_account_id` text,
	`incoming_term_id` text,
	`state` text DEFAULT 'open' NOT NULL,
	`ready_at` integer,
	`received_at` integer,
	`received_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_governance_handover_packs_post_id_governance_posts_id_fk` FOREIGN KEY (`post_id`) REFERENCES `governance_posts`(`id`),
	CONSTRAINT `fk_governance_handover_packs_term_id_governance_terms_id_fk` FOREIGN KEY (`term_id`) REFERENCES `governance_terms`(`id`),
	CONSTRAINT `fk_governance_handover_packs_incoming_term_id_governance_terms_id_fk` FOREIGN KEY (`incoming_term_id`) REFERENCES `governance_terms`(`id`),
	CONSTRAINT "governance_handover_packs_state" CHECK("state" IN ('open', 'ready', 'received')),
	CONSTRAINT "governance_handover_packs_year_from" CHECK("year_from" GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
	CONSTRAINT "governance_handover_packs_ready" CHECK(("state" = 'open') = ("ready_at" IS NULL)),
	CONSTRAINT "governance_handover_packs_received" CHECK(("state" = 'received') = ("received_at" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE `governance_handover_sections` (
	`pack_id` text NOT NULL,
	`section` text NOT NULL,
	`blocks` text,
	`taken_at` integer NOT NULL,
	CONSTRAINT `governance_handover_sections_pk` PRIMARY KEY(`pack_id`, `section`),
	CONSTRAINT `fk_governance_handover_sections_pack_id_governance_handover_packs_id_fk` FOREIGN KEY (`pack_id`) REFERENCES `governance_handover_packs`(`id`)
);
--> statement-breakpoint
CREATE TABLE `governance_meeting_attendance` (
	`meeting_id` text NOT NULL,
	`account_id` text NOT NULL,
	`expected` integer NOT NULL,
	`status` text DEFAULT 'expected' NOT NULL,
	`recorded_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `governance_meeting_attendance_pk` PRIMARY KEY(`meeting_id`, `account_id`),
	CONSTRAINT `fk_governance_meeting_attendance_meeting_id_governance_meetings_id_fk` FOREIGN KEY (`meeting_id`) REFERENCES `governance_meetings`(`id`),
	CONSTRAINT "governance_meeting_attendance_status" CHECK("status" IN ('expected', 'apologies', 'present', 'absent'))
);
--> statement-breakpoint
CREATE TABLE `governance_meeting_items` (
	`id` text PRIMARY KEY,
	`meeting_id` text NOT NULL,
	`position` integer NOT NULL,
	`standard` text,
	`title` text NOT NULL,
	`presenter_post_id` text,
	`presenter_account_id` text,
	`notes` text,
	`reserved` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_governance_meeting_items_meeting_id_governance_meetings_id_fk` FOREIGN KEY (`meeting_id`) REFERENCES `governance_meetings`(`id`),
	CONSTRAINT `fk_governance_meeting_items_presenter_post_id_governance_posts_id_fk` FOREIGN KEY (`presenter_post_id`) REFERENCES `governance_posts`(`id`),
	CONSTRAINT "governance_meeting_items_standard_list" CHECK("standard" IS NULL OR "standard" IN ('apologies', 'last_minutes', 'matters_arising')),
	CONSTRAINT "governance_meeting_items_title" CHECK(length("title") BETWEEN 1 AND 200),
	CONSTRAINT "governance_meeting_items_presenter" CHECK("presenter_post_id" IS NULL OR "presenter_account_id" IS NULL),
	CONSTRAINT "governance_meeting_items_notes" CHECK("notes" IS NULL OR length("notes") <= 4000)
);
--> statement-breakpoint
CREATE TABLE `governance_meetings` (
	`id` text PRIMARY KEY,
	`body_id` text NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`starts_at` integer NOT NULL,
	`ends_at` integer NOT NULL,
	`space_id` text,
	`place` text,
	`online_link` text,
	`state` text DEFAULT 'draft' NOT NULL,
	`late_notice_reason` text,
	`agenda_sent_at` integer,
	`quorum_met` integer,
	`minutes_document_id` text,
	`cancel_reason` text,
	`created_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_governance_meetings_body_id_governance_bodies_id_fk` FOREIGN KEY (`body_id`) REFERENCES `governance_bodies`(`id`),
	CONSTRAINT `fk_governance_meetings_space_id_core_spaces_id_fk` FOREIGN KEY (`space_id`) REFERENCES `core_spaces`(`id`),
	CONSTRAINT `fk_governance_meetings_minutes_document_id_governance_documents_id_fk` FOREIGN KEY (`minutes_document_id`) REFERENCES `governance_documents`(`id`),
	CONSTRAINT "governance_meetings_kind" CHECK("kind" IN ('ordinary', 'annual', 'extraordinary')),
	CONSTRAINT "governance_meetings_state_list" CHECK("state" IN ('draft', 'agenda_sent', 'held', 'minutes_approved', 'cancelled')),
	CONSTRAINT "governance_meetings_title" CHECK(length("title") BETWEEN 1 AND 200),
	CONSTRAINT "governance_meetings_times" CHECK("ends_at" > "starts_at"),
	CONSTRAINT "governance_meetings_place" CHECK("place" IS NULL OR length("place") <= 200),
	CONSTRAINT "governance_meetings_link" CHECK("online_link" IS NULL OR (length("online_link") <= 500 AND "online_link" LIKE 'https://%')),
	CONSTRAINT "governance_meetings_late" CHECK("late_notice_reason" IS NULL OR length("late_notice_reason") <= 500),
	CONSTRAINT "governance_meetings_cancel" CHECK(("state" = 'cancelled') = ("cancel_reason" IS NOT NULL) AND ("cancel_reason" IS NULL OR length("cancel_reason") <= 500)),
	CONSTRAINT "governance_meetings_sent" CHECK(("state" = 'draft') = ("agenda_sent_at" IS NULL) OR "state" = 'cancelled')
);
--> statement-breakpoint
CREATE TABLE `governance_post_checklist_items` (
	`id` text PRIMARY KEY,
	`post_id` text NOT NULL,
	`text` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`archived_at` integer,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_governance_post_checklist_items_post_id_governance_posts_id_fk` FOREIGN KEY (`post_id`) REFERENCES `governance_posts`(`id`),
	CONSTRAINT "governance_post_checklist_items_text" CHECK(length("text") BETWEEN 1 AND 200)
);
--> statement-breakpoint
CREATE TABLE `governance_posts` (
	`id` text PRIMARY KEY,
	`body_id` text NOT NULL,
	`key` text NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`role_address` text,
	`seats` integer DEFAULT 1 NOT NULL,
	`electable` integer DEFAULT false NOT NULL,
	`term_rule` text NOT NULL,
	`term_days` integer,
	`requirements` text DEFAULT '[]' NOT NULL,
	`listed` integer DEFAULT true NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`archived_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_governance_posts_body_id_governance_bodies_id_fk` FOREIGN KEY (`body_id`) REFERENCES `governance_bodies`(`id`),
	CONSTRAINT "governance_posts_key_shape" CHECK(length("key") BETWEEN 1 AND 40 AND "key" NOT GLOB '*[^a-z0-9-]*'),
	CONSTRAINT "governance_posts_name_length" CHECK(length("name") BETWEEN 1 AND 80),
	CONSTRAINT "governance_posts_description" CHECK("description" IS NULL OR length("description") <= 1000),
	CONSTRAINT "governance_posts_role_address" CHECK("role_address" IS NULL OR length("role_address") <= 254),
	CONSTRAINT "governance_posts_seats" CHECK("seats" BETWEEN 1 AND 20),
	CONSTRAINT "governance_posts_rule" CHECK("term_rule" IN ('year_end', 'days', 'open')),
	CONSTRAINT "governance_posts_days" CHECK(("term_rule" = 'days') = ("term_days" IS NOT NULL) AND ("term_days" IS NULL OR "term_days" BETWEEN 1 AND 3650)),
	CONSTRAINT "governance_posts_requirements" CHECK(json_array_length("requirements") <= 5)
);
--> statement-breakpoint
CREATE TABLE `governance_sign_offs` (
	`id` text PRIMARY KEY,
	`version_id` text NOT NULL,
	`kind` text NOT NULL,
	`account_id` text,
	`capacity` text,
	`signed_at` integer NOT NULL,
	CONSTRAINT `fk_governance_sign_offs_version_id_governance_document_versions_id_fk` FOREIGN KEY (`version_id`) REFERENCES `governance_document_versions`(`id`),
	CONSTRAINT "governance_sign_offs_kind" CHECK("kind" IN ('approved', 'reviewed-unchanged')),
	CONSTRAINT "governance_sign_offs_capacity" CHECK("capacity" IS NULL OR length("capacity") <= 80)
);
--> statement-breakpoint
CREATE TABLE `governance_term_ends` (
	`term_id` text PRIMARY KEY NOT NULL,
	`ended_on` text NOT NULL,
	`reason` text NOT NULL,
	`ended_by` text,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_governance_term_ends_term_id_governance_terms_id_fk` FOREIGN KEY (`term_id`) REFERENCES `governance_terms`(`id`),
	CONSTRAINT "governance_term_ends_reason" CHECK("reason" IN ('resigned', 'removed', 'replaced', 'recorded-in-error', 'other')),
	CONSTRAINT "governance_term_ends_day" CHECK("ended_on" GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]')
);
--> statement-breakpoint
CREATE TABLE `governance_term_listings` (
	`term_id` text PRIMARY KEY NOT NULL,
	`show_name` integer DEFAULT false NOT NULL,
	`display_name` text,
	`bio` text,
	`agreed_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_governance_term_listings_term_id_governance_terms_id_fk` FOREIGN KEY (`term_id`) REFERENCES `governance_terms`(`id`),
	CONSTRAINT "governance_term_listings_name" CHECK("display_name" IS NULL OR length("display_name") BETWEEN 1 AND 80),
	CONSTRAINT "governance_term_listings_bio" CHECK("bio" IS NULL OR length("bio") <= 600)
);
--> statement-breakpoint
CREATE TABLE `governance_terms` (
	`id` text PRIMARY KEY,
	`post_id` text NOT NULL,
	`account_id` text NOT NULL,
	`capacity` text NOT NULL,
	`starts_on` text NOT NULL,
	`ends_on` text,
	`source` text,
	`recorded_by` text NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_governance_terms_post_id_governance_posts_id_fk` FOREIGN KEY (`post_id`) REFERENCES `governance_posts`(`id`),
	CONSTRAINT "governance_terms_capacity" CHECK("capacity" IN ('elected', 'appointed', 'co-opted', 'acting')),
	CONSTRAINT "governance_terms_starts" CHECK("starts_on" GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
	CONSTRAINT "governance_terms_ends_after" CHECK("ends_on" IS NULL OR ("ends_on" GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]' AND "ends_on" >= "starts_on")),
	CONSTRAINT "governance_terms_source" CHECK("source" IS NULL OR length("source") <= 120)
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
CREATE INDEX `elections_tie_draws_contest` ON `elections_tie_draws` (`contest_id`);--> statement-breakpoint
CREATE INDEX `governance_actions_owner_account` ON `governance_actions` (`owner_account_id`,`state`);--> statement-breakpoint
CREATE INDEX `governance_actions_owner_post` ON `governance_actions` (`owner_post_id`,`state`);--> statement-breakpoint
CREATE INDEX `governance_actions_body` ON `governance_actions` (`body_id`,`state`,`due_on`);--> statement-breakpoint
CREATE INDEX `governance_actions_meeting` ON `governance_actions` (`meeting_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `governance_bodies_name` ON `governance_bodies` (`name`) WHERE archived_at IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `governance_document_versions_number` ON `governance_document_versions` (`document_id`,`number`);--> statement-breakpoint
CREATE INDEX `governance_documents_record` ON `governance_documents` (`record_type`,`record_id`,`kind`);--> statement-breakpoint
CREATE INDEX `governance_documents_review` ON `governance_documents` (`next_review_on`);--> statement-breakpoint
CREATE INDEX `governance_documents_owner_post` ON `governance_documents` (`owner_post_id`);--> statement-breakpoint
CREATE INDEX `governance_documents_owner_account` ON `governance_documents` (`owner_account_id`);--> statement-breakpoint
CREATE INDEX `governance_feedback_state` ON `governance_feedback` (`state`,`created_at`);--> statement-breakpoint
CREATE INDEX `governance_feedback_reporter` ON `governance_feedback` (`reporter_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `governance_handover_items_pack` ON `governance_handover_items` (`pack_id`,`sort_order`);--> statement-breakpoint
CREATE INDEX `governance_handover_notes_pack` ON `governance_handover_notes` (`pack_id`,`sort_order`);--> statement-breakpoint
CREATE UNIQUE INDEX `governance_handover_packs_year` ON `governance_handover_packs` (`post_id`,`year_from`);--> statement-breakpoint
CREATE INDEX `governance_handover_packs_outgoing` ON `governance_handover_packs` (`outgoing_account_id`);--> statement-breakpoint
CREATE INDEX `governance_meeting_attendance_account` ON `governance_meeting_attendance` (`account_id`);--> statement-breakpoint
CREATE INDEX `governance_meeting_items_meeting` ON `governance_meeting_items` (`meeting_id`,`position`);--> statement-breakpoint
CREATE UNIQUE INDEX `governance_meeting_items_standard` ON `governance_meeting_items` (`meeting_id`,`standard`) WHERE standard IS NOT NULL;--> statement-breakpoint
CREATE INDEX `governance_meetings_body` ON `governance_meetings` (`body_id`,`starts_at`);--> statement-breakpoint
CREATE INDEX `governance_meetings_state` ON `governance_meetings` (`state`,`starts_at`);--> statement-breakpoint
CREATE INDEX `governance_post_checklist_items_post` ON `governance_post_checklist_items` (`post_id`,`sort_order`);--> statement-breakpoint
CREATE UNIQUE INDEX `governance_posts_key` ON `governance_posts` (`key`);--> statement-breakpoint
CREATE INDEX `governance_posts_body` ON `governance_posts` (`body_id`,`sort_order`);--> statement-breakpoint
CREATE INDEX `governance_sign_offs_version` ON `governance_sign_offs` (`version_id`);--> statement-breakpoint
CREATE INDEX `governance_terms_post` ON `governance_terms` (`post_id`,`starts_on`);--> statement-breakpoint
CREATE INDEX `governance_terms_account` ON `governance_terms` (`account_id`);--> statement-breakpoint
CREATE INDEX `governance_terms_ends` ON `governance_terms` (`ends_on`);
--> statement-breakpoint
DROP TRIGGER IF EXISTS `governance_terms_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `governance_terms_append_only_delete` BEFORE DELETE ON `governance_terms` BEGIN SELECT RAISE(ABORT, 'append-only: governance_terms'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `governance_terms_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `governance_terms_append_only_update` BEFORE UPDATE ON `governance_terms` WHEN NOT (NEW.`id` IS OLD.`id` AND NEW.`post_id` IS OLD.`post_id` AND NEW.`account_id` IS OLD.`account_id` AND NEW.`capacity` IS OLD.`capacity` AND NEW.`starts_on` IS OLD.`starts_on` AND NEW.`ends_on` IS OLD.`ends_on` AND NEW.`source` IS OLD.`source` AND NEW.`recorded_by` IS OLD.`recorded_by` AND NEW.`created_at` IS OLD.`created_at`) BEGIN SELECT RAISE(ABORT, 'append-only: governance_terms'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `governance_term_ends_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `governance_term_ends_append_only_delete` BEFORE DELETE ON `governance_term_ends` BEGIN SELECT RAISE(ABORT, 'append-only: governance_term_ends'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `governance_term_ends_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `governance_term_ends_append_only_update` BEFORE UPDATE ON `governance_term_ends` WHEN NOT (NEW.`term_id` IS OLD.`term_id` AND NEW.`ended_on` IS OLD.`ended_on` AND NEW.`reason` IS OLD.`reason` AND NEW.`ended_by` IS OLD.`ended_by` AND NEW.`created_at` IS OLD.`created_at`) BEGIN SELECT RAISE(ABORT, 'append-only: governance_term_ends'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `governance_document_versions_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `governance_document_versions_append_only_delete` BEFORE DELETE ON `governance_document_versions` BEGIN SELECT RAISE(ABORT, 'append-only: governance_document_versions'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `governance_document_versions_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `governance_document_versions_append_only_update` BEFORE UPDATE ON `governance_document_versions` WHEN NOT (NEW.`id` IS OLD.`id` AND NEW.`document_id` IS OLD.`document_id` AND NEW.`number` IS OLD.`number` AND NEW.`file_id` IS OLD.`file_id` AND NEW.`policy_version_id` IS OLD.`policy_version_id` AND NEW.`change_note` IS OLD.`change_note` AND NEW.`uploaded_by` IS OLD.`uploaded_by` AND NEW.`created_at` IS OLD.`created_at`) BEGIN SELECT RAISE(ABORT, 'append-only: governance_document_versions'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `governance_sign_offs_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `governance_sign_offs_append_only_delete` BEFORE DELETE ON `governance_sign_offs` BEGIN SELECT RAISE(ABORT, 'append-only: governance_sign_offs'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `governance_sign_offs_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `governance_sign_offs_append_only_update` BEFORE UPDATE ON `governance_sign_offs` WHEN NOT (NEW.`id` IS OLD.`id` AND NEW.`version_id` IS OLD.`version_id` AND NEW.`kind` IS OLD.`kind` AND NEW.`account_id` IS OLD.`account_id` AND NEW.`capacity` IS OLD.`capacity` AND NEW.`signed_at` IS OLD.`signed_at`) BEGIN SELECT RAISE(ABORT, 'append-only: governance_sign_offs'); END;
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
