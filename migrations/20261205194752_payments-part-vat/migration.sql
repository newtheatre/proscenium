CREATE TABLE `payments_part_vat` (
	`id` text PRIMARY KEY,
	`part_id` text NOT NULL,
	`refund_id` text,
	`owner_code` text NOT NULL,
	`posted_code` text NOT NULL,
	`gross_minor` integer NOT NULL,
	`tax_minor` integer NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_payments_part_vat_part_id_payments_intent_parts_id_fk` FOREIGN KEY (`part_id`) REFERENCES `payments_intent_parts`(`id`),
	CONSTRAINT `fk_payments_part_vat_refund_id_payments_refunds_id_fk` FOREIGN KEY (`refund_id`) REFERENCES `payments_refunds`(`id`)
);
--> statement-breakpoint
CREATE INDEX `payments_part_vat_part` ON `payments_part_vat` (`part_id`,`owner_code`);--> statement-breakpoint
CREATE UNIQUE INDEX `payments_part_vat_once` ON `payments_part_vat` (`part_id`,coalesce("refund_id", ''),`owner_code`);
--> statement-breakpoint
DROP TRIGGER IF EXISTS `payments_part_vat_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `payments_part_vat_append_only_delete` BEFORE DELETE ON `payments_part_vat` BEGIN SELECT RAISE(ABORT, 'append-only: payments_part_vat'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `payments_part_vat_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `payments_part_vat_append_only_update` BEFORE UPDATE ON `payments_part_vat` WHEN NOT (NEW.`id` IS OLD.`id` AND NEW.`part_id` IS OLD.`part_id` AND NEW.`refund_id` IS OLD.`refund_id` AND NEW.`owner_code` IS OLD.`owner_code` AND NEW.`posted_code` IS OLD.`posted_code` AND NEW.`gross_minor` IS OLD.`gross_minor` AND NEW.`tax_minor` IS OLD.`tax_minor` AND NEW.`created_at` IS OLD.`created_at`) BEGIN SELECT RAISE(ABORT, 'append-only: payments_part_vat'); END;
