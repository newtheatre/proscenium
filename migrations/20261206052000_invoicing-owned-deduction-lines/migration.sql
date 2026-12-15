PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_invoicing_lines` (
	`id` text PRIMARY KEY,
	`invoice_id` text NOT NULL,
	`position` integer NOT NULL,
	`description` text NOT NULL,
	`quantity_milli` integer NOT NULL,
	`unit_minor` integer NOT NULL,
	`net_minor` integer NOT NULL,
	`tax_code` text DEFAULT 'none' NOT NULL,
	`tax_minor` integer DEFAULT 0 NOT NULL,
	`tax_rate_bp` integer DEFAULT 0 NOT NULL,
	`account_id` text,
	`owner_key` text,
	`production_id` text,
	`performance_id` text,
	`budget_line_id` text,
	`budget_request_id` text,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_invoicing_lines_invoice_id_invoicing_invoices_id_fk` FOREIGN KEY (`invoice_id`) REFERENCES `invoicing_invoices`(`id`),
	CONSTRAINT `fk_invoicing_lines_account_id_finance_accounts_id_fk` FOREIGN KEY (`account_id`) REFERENCES `finance_accounts`(`id`),
	CONSTRAINT "invoicing_lines_description" CHECK(length("description") BETWEEN 1 AND 300),
	CONSTRAINT "invoicing_lines_quantity" CHECK("quantity_milli" BETWEEN 1 AND 1000000000),
	CONSTRAINT "invoicing_lines_amounts" CHECK(("unit_minor" >= 0 AND "net_minor" >= 0 AND "tax_minor" >= 0) OR ("owner_key" IS NOT NULL AND "net_minor" * "tax_minor" >= 0)),
	CONSTRAINT "invoicing_lines_none" CHECK("tax_code" <> 'none' OR "tax_minor" = 0),
	CONSTRAINT "invoicing_lines_rate" CHECK("tax_rate_bp" BETWEEN 0 AND 10000),
	CONSTRAINT "invoicing_lines_account" CHECK("owner_key" IS NOT NULL OR "account_id" IS NOT NULL)
);
--> statement-breakpoint
INSERT INTO `__new_invoicing_lines`(`id`, `invoice_id`, `position`, `description`, `quantity_milli`, `unit_minor`, `net_minor`, `tax_code`, `tax_minor`, `tax_rate_bp`, `account_id`, `owner_key`, `production_id`, `performance_id`, `budget_line_id`, `budget_request_id`, `created_at`) SELECT `id`, `invoice_id`, `position`, `description`, `quantity_milli`, `unit_minor`, `net_minor`, `tax_code`, `tax_minor`, `tax_rate_bp`, `account_id`, `owner_key`, `production_id`, `performance_id`, `budget_line_id`, `budget_request_id`, `created_at` FROM `invoicing_lines`;--> statement-breakpoint
DROP TABLE `invoicing_lines`;--> statement-breakpoint
ALTER TABLE `__new_invoicing_lines` RENAME TO `invoicing_lines`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `invoicing_lines_position` ON `invoicing_lines` (`invoice_id`,`position`);