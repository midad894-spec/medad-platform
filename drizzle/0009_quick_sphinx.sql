CREATE TABLE `section_buttons` (
	`id` int AUTO_INCREMENT NOT NULL,
	`sectionId` int NOT NULL,
	`label` varchar(100) NOT NULL,
	`href` varchar(250) NOT NULL,
	`sortOrder` int NOT NULL DEFAULT 0,
	`visible` boolean NOT NULL DEFAULT true,
	CONSTRAINT `section_buttons_id` PRIMARY KEY(`id`)
);
