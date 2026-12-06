CREATE TABLE `uptime_checks` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`checked_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`network` enum('ok','down','unknown') NOT NULL,
	`response_time_ms` int,
	`error` text,
	`interval_seconds` int NOT NULL,
	CONSTRAINT `uptime_checks_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `uptime_checks_checked_at_idx` ON `uptime_checks` (`checked_at`);