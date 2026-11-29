CREATE TABLE `fundraising_collections` (
	`id` text PRIMARY KEY,
	`collected_on` text NOT NULL,
	`performance_id` text,
	`space_id` text,
	`fund_id` text,
	`total_minor` integer NOT NULL,
	`over_limit_minor` integer DEFAULT 0 NOT NULL,
	`currency` text NOT NULL,
	`counted_by_id` text NOT NULL,
	`checked_by_id` text,
	`checked_at` integer,
	`banked_on` text,
	`donation_id` text,
	`beneficiary_name` text,
	`handed_over_on` text,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_fundraising_collections_fund_id_fundraising_funds_id_fk` FOREIGN KEY (`fund_id`) REFERENCES `fundraising_funds`(`id`),
	CONSTRAINT `fk_fundraising_collections_donation_id_fundraising_donations_id_fk` FOREIGN KEY (`donation_id`) REFERENCES `fundraising_donations`(`id`),
	CONSTRAINT "fundraising_collections_total" CHECK("total_minor" >= 0 AND "over_limit_minor" >= 0 AND "over_limit_minor" <= "total_minor"),
	CONSTRAINT "fundraising_collections_for" CHECK(("beneficiary_name" IS NULL) <> ("fund_id" IS NULL)),
	CONSTRAINT "fundraising_collections_beneficiary" CHECK("beneficiary_name" IS NULL OR length("beneficiary_name") BETWEEN 1 AND 120),
	CONSTRAINT "fundraising_collections_handed" CHECK("handed_over_on" IS NULL OR ("beneficiary_name" IS NOT NULL AND "checked_by_id" IS NOT NULL)),
	CONSTRAINT "fundraising_collections_banked" CHECK("banked_on" IS NULL OR "beneficiary_name" IS NULL),
	CONSTRAINT "fundraising_collections_counters" CHECK("checked_by_id" IS NULL OR "checked_by_id" <> "counted_by_id")
);
--> statement-breakpoint
CREATE INDEX `fundraising_collections_collected` ON `fundraising_collections` (`collected_on`);