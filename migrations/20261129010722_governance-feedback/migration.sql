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
CREATE INDEX `governance_feedback_state` ON `governance_feedback` (`state`,`created_at`);--> statement-breakpoint
CREATE INDEX `governance_feedback_reporter` ON `governance_feedback` (`reporter_id`,`created_at`);