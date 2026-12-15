CREATE TABLE `core_navigation_pins` (
	`account_id` text NOT NULL,
	`entry_id` text NOT NULL,
	`position` integer NOT NULL,
	CONSTRAINT `core_navigation_pins_pk` PRIMARY KEY(`account_id`, `entry_id`)
);
