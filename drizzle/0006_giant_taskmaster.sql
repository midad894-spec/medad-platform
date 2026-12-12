CREATE TABLE `social_links` (
	`id` int AUTO_INCREMENT NOT NULL,
	`label` varchar(100) NOT NULL,
	`url` text NOT NULL,
	`icon` varchar(40),
	`sortOrder` int NOT NULL DEFAULT 0,
	`visible` boolean NOT NULL DEFAULT true,
	CONSTRAINT `social_links_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `certificates` ADD `displayName` varchar(180);--> statement-breakpoint
ALTER TABLE `course_lessons` ADD `lessonDate` timestamp;--> statement-breakpoint
ALTER TABLE `users` ADD `passwordHash` text;