CREATE TABLE `productions_licence_fees` (
	`id` text PRIMARY KEY,
	`licence_id` text NOT NULL,
	`kind` text NOT NULL,
	`amount_minor` integer NOT NULL,
	`estimated` integer DEFAULT false NOT NULL,
	`due_on` text NOT NULL,
	`settled_on` text,
	`withdrawn_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_productions_licence_fees_licence_id_productions_licences_id_fk` FOREIGN KEY (`licence_id`) REFERENCES `productions_licences`(`id`),
	CONSTRAINT "productions_licence_fees_kind" CHECK("kind" IN ('deposit', 'advance', 'flat', 'royalty', 'materials-hire', 'other')),
	CONSTRAINT "productions_licence_fees_amount" CHECK("amount_minor" >= 0)
);
--> statement-breakpoint
CREATE TABLE `productions_licence_materials` (
	`id` text PRIMARY KEY,
	`licence_id` text NOT NULL,
	`description` text NOT NULL,
	`quantity` integer DEFAULT 1 NOT NULL,
	`received_on` text,
	`due_back_on` text,
	`returned_on` text,
	`deposit_minor` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_productions_licence_materials_licence_id_productions_licences_id_fk` FOREIGN KEY (`licence_id`) REFERENCES `productions_licences`(`id`),
	CONSTRAINT "productions_licence_materials_description" CHECK(length("description") BETWEEN 1 AND 120),
	CONSTRAINT "productions_licence_materials_quantity" CHECK("quantity" >= 1),
	CONSTRAINT "productions_licence_materials_deposit" CHECK("deposit_minor" IS NULL OR "deposit_minor" >= 0)
);
--> statement-breakpoint
CREATE INDEX `productions_licence_fees_licence` ON `productions_licence_fees` (`licence_id`,`due_on`);--> statement-breakpoint
CREATE INDEX `productions_licence_materials_licence` ON `productions_licence_materials` (`licence_id`);--> statement-breakpoint
CREATE INDEX `productions_licence_materials_due` ON `productions_licence_materials` (`returned_on`,`due_back_on`);