CREATE TABLE `core_merge_dismissals` (
	`account_a_id` text NOT NULL,
	`account_b_id` text NOT NULL,
	`dismissed_by` text NOT NULL,
	`dismissed_at` integer NOT NULL,
	CONSTRAINT `core_merge_dismissals_pk` PRIMARY KEY(`account_a_id`, `account_b_id`),
	CONSTRAINT "core_merge_dismissals_ordered" CHECK(account_a_id < account_b_id)
);
