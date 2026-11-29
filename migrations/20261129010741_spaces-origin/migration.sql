ALTER TABLE `spaces_bookables` ADD `origin` text;--> statement-breakpoint
CREATE UNIQUE INDEX `spaces_bookables_origin` ON `spaces_bookables` (`origin`) WHERE origin IS NOT NULL;