ALTER TABLE `contact_messages` ADD `studentRead` boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `contact_messages` ADD `deletedForAdmin` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `contact_messages` ADD `deletedForStudent` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `student_messages` ADD `deletedForAdmin` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `student_messages` ADD `deletedForStudent` boolean DEFAULT false NOT NULL;