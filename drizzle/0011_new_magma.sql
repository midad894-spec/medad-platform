ALTER TABLE `courses` MODIFY COLUMN `status` enum('upcoming','active','completed','draft','hidden') NOT NULL DEFAULT 'draft';--> statement-breakpoint
ALTER TABLE `course_lessons` ADD `isClosed` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `courses` ADD `registrationLimit` int;--> statement-breakpoint
ALTER TABLE `courses` ADD `registrationClosesAt` timestamp;