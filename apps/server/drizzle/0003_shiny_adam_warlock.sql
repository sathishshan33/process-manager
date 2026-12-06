CREATE TABLE `uptime_checks_archive` (
	`id` bigint unsigned NOT NULL,
	`checked_at` datetime(3) NOT NULL,
	`network` enum('ok','down','unknown') NOT NULL,
	`response_time_ms` int,
	`error` text,
	`interval_seconds` int NOT NULL,
	`archived_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `uptime_checks_archive_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `uptime_checks_archive_checked_at_idx` ON `uptime_checks_archive` (`checked_at`);