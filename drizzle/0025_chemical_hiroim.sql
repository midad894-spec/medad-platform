CREATE TABLE `course_stage_progress` (
	`id` int AUTO_INCREMENT NOT NULL,
	`stageId` int NOT NULL,
	`userId` int NOT NULL,
	`status` enum('locked','active','passed','failed','excluded') NOT NULL DEFAULT 'locked',
	`score` int,
	`percentage` int,
	`note` text,
	`reviewedAt` timestamp,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `course_stage_progress_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `course_stages` (
	`id` int AUTO_INCREMENT NOT NULL,
	`courseId` int NOT NULL,
	`title` varchar(240) NOT NULL,
	`description` text,
	`examId` int,
	`sortOrder` int NOT NULL DEFAULT 1,
	`passingScore` int NOT NULL DEFAULT 60,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `course_stages_id` PRIMARY KEY(`id`)
);
