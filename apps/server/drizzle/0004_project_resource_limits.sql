ALTER TABLE `projects` ADD `cpu_max_cores` float;
--> statement-breakpoint
ALTER TABLE `projects` ADD `cpu_max_percent_per_core` int;
--> statement-breakpoint
ALTER TABLE `projects` ADD `memory_max_bytes` bigint unsigned;
