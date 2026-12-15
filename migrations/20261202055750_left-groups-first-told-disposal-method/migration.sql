ALTER TABLE `availability_request_people` ADD `left_groups` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `rehearsals_call_people` ADD `first_told_version` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
DROP INDEX IF EXISTS `inventory_disposals_open`;--> statement-breakpoint
CREATE UNIQUE INDEX `inventory_disposals_open_method` ON `inventory_disposals` (`item_id`,`method`) WHERE state IN ('proposed', 'approved');