ALTER TABLE `contact_messages` ADD `userId` int;--> statement-breakpoint
ALTER TABLE `contact_messages` ADD `reply` text;--> statement-breakpoint
ALTER TABLE `contact_messages` ADD `repliedAt` timestamp;