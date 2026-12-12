ALTER TABLE `course_exams` ADD `gradingMode` enum('auto','manual') DEFAULT 'auto' NOT NULL;--> statement-breakpoint
ALTER TABLE `exam_attempts` ADD `published` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `exam_attempts` ADD `feedback` text;--> statement-breakpoint
ALTER TABLE `exam_attempts` ADD `gradedAt` timestamp;--> statement-breakpoint
ALTER TABLE `exam_questions` ADD `questionType` enum('choice','essay') DEFAULT 'choice' NOT NULL;--> statement-breakpoint
ALTER TABLE `exam_questions` ADD `correctOptions` text;