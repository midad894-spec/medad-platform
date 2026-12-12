CREATE TABLE `course_exams` (
	`id` int AUTO_INCREMENT NOT NULL,
	`courseId` int NOT NULL,
	`title` varchar(240) NOT NULL,
	`instructions` text,
	`opensAt` timestamp,
	`closesAt` timestamp,
	`passingScore` int NOT NULL DEFAULT 60,
	`maxAttempts` int NOT NULL DEFAULT 1,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `course_exams_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `exam_attempts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`examId` int NOT NULL,
	`userId` int NOT NULL,
	`score` int NOT NULL,
	`total` int NOT NULL,
	`percentage` int NOT NULL,
	`passed` boolean NOT NULL,
	`answers` text,
	`submittedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `exam_attempts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `exam_questions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`examId` int NOT NULL,
	`prompt` text NOT NULL,
	`optionA` varchar(500) NOT NULL,
	`optionB` varchar(500) NOT NULL,
	`optionC` varchar(500),
	`optionD` varchar(500),
	`correctOption` enum('a','b','c','d') NOT NULL,
	`points` int NOT NULL DEFAULT 1,
	CONSTRAINT `exam_questions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `enrollments` MODIFY COLUMN `status` enum('active','completed','paused','blocked') NOT NULL DEFAULT 'active';--> statement-breakpoint
ALTER TABLE `courses` ADD `registrationClosed` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `courses` ADD `passingScore` int;--> statement-breakpoint
ALTER TABLE `enrollments` ADD `blockReason` text;--> statement-breakpoint
ALTER TABLE `enrollments` ADD `blockedAt` timestamp;--> statement-breakpoint
ALTER TABLE `enrollments` ADD `overrideAt` timestamp;