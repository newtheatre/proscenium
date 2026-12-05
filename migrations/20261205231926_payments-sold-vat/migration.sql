CREATE TABLE `payments_refund_vat` (
	`id` text PRIMARY KEY,
	`refund_id` text NOT NULL,
	`part_id` text NOT NULL,
	`shares` text NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_payments_refund_vat_refund_id_payments_refunds_id_fk` FOREIGN KEY (`refund_id`) REFERENCES `payments_refunds`(`id`),
	CONSTRAINT `fk_payments_refund_vat_part_id_payments_intent_parts_id_fk` FOREIGN KEY (`part_id`) REFERENCES `payments_intent_parts`(`id`)
);
--> statement-breakpoint
ALTER TABLE `payments_intent_parts` ADD `sold_vat` text;--> statement-breakpoint
CREATE UNIQUE INDEX `payments_refund_vat_refund` ON `payments_refund_vat` (`refund_id`);--> statement-breakpoint
CREATE INDEX `payments_refund_vat_part` ON `payments_refund_vat` (`part_id`);
--> statement-breakpoint
DROP TRIGGER IF EXISTS `payments_refund_vat_append_only_delete`;
--> statement-breakpoint
CREATE TRIGGER `payments_refund_vat_append_only_delete` BEFORE DELETE ON `payments_refund_vat` BEGIN SELECT RAISE(ABORT, 'append-only: payments_refund_vat'); END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `payments_refund_vat_append_only_update`;
--> statement-breakpoint
CREATE TRIGGER `payments_refund_vat_append_only_update` BEFORE UPDATE ON `payments_refund_vat` WHEN NOT (NEW.`id` IS OLD.`id` AND NEW.`refund_id` IS OLD.`refund_id` AND NEW.`part_id` IS OLD.`part_id` AND NEW.`shares` IS OLD.`shares` AND NEW.`created_at` IS OLD.`created_at`) BEGIN SELECT RAISE(ABORT, 'append-only: payments_refund_vat'); END;
