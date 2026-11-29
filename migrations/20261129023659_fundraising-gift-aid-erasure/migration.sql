CREATE TABLE `fundraising_declaration_erasures` (
	`declaration_id` text PRIMARY KEY,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_fundraising_declaration_erasures_declaration_id_fundraising_declarations_id_fk` FOREIGN KEY (`declaration_id`) REFERENCES `fundraising_declarations`(`id`)
);
