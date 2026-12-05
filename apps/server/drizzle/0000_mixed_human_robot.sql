CREATE TABLE `auth_sessions` (
	`id` varchar(36) NOT NULL,
	`token_hash` varchar(64) NOT NULL,
	`username` varchar(120) NOT NULL,
	`expires_at` datetime(3) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`last_seen_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `auth_sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `auth_sessions_token_unique` UNIQUE(`token_hash`)
);
--> statement-breakpoint
CREATE TABLE `deployments` (
	`id` varchar(36) NOT NULL,
	`project_id` varchar(36) NOT NULL,
	`commit_hash` varchar(64),
	`commit_message` text,
	`branch` varchar(255) NOT NULL DEFAULT 'main',
	`status` enum('queued','running','success','failed','cancelled') NOT NULL DEFAULT 'queued',
	`trigger` enum('manual','auto','rollback') NOT NULL DEFAULT 'manual',
	`error` text,
	`deployment_logs` longtext,
	`options` text,
	`started_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`completed_at` datetime(3),
	CONSTRAINT `deployments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `process_sessions` (
	`id` varchar(36) NOT NULL,
	`project_id` varchar(36) NOT NULL,
	`pid` int NOT NULL,
	`process_start_time` varchar(64) NOT NULL,
	`command` text NOT NULL,
	`session_uuid` varchar(64) NOT NULL,
	`status` enum('starting','running','stopping','stopped','crashed','lost') NOT NULL DEFAULT 'starting',
	`started_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`stopped_at` datetime(3),
	`exit_code` int,
	`exit_signal` varchar(32),
	CONSTRAINT `process_sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `process_sessions_uuid_unique` UNIQUE(`session_uuid`)
);
--> statement-breakpoint
CREATE TABLE `project_logs` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`project_id` varchar(36) NOT NULL,
	`session_id` varchar(36),
	`log_type` enum('stdout','stderr','system') NOT NULL,
	`message` text NOT NULL,
	`timestamp` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `project_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `projects` (
	`id` varchar(36) NOT NULL,
	`name` varchar(120) NOT NULL,
	`slug` varchar(140) NOT NULL,
	`repository_url` varchar(2048) NOT NULL,
	`branch` varchar(255) NOT NULL DEFAULT 'main',
	`install_directory` varchar(4096) NOT NULL,
	`runtime_type` enum('node','python','bun','other') NOT NULL,
	`install_command` text,
	`build_command` text,
	`start_command` text NOT NULL,
	`environment_variables` longtext NOT NULL,
	`port` int,
	`desired_state` enum('running','stopped') NOT NULL DEFAULT 'stopped',
	`restart_policy` enum('always','on-failure','never') NOT NULL DEFAULT 'on-failure',
	`max_restarts` int NOT NULL DEFAULT 5,
	`restart_delay_ms` int NOT NULL DEFAULT 2000,
	`stop_timeout_ms` int NOT NULL DEFAULT 10000,
	`install_on_deploy` boolean NOT NULL DEFAULT true,
	`last_commit_hash` varchar(64),
	`last_commit_message` text,
	`last_deployed_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `projects_id` PRIMARY KEY(`id`),
	CONSTRAINT `projects_name_unique` UNIQUE(`name`),
	CONSTRAINT `projects_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `resource_samples` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`project_id` varchar(36) NOT NULL,
	`cpu_percent` float NOT NULL DEFAULT 0,
	`memory_bytes` bigint unsigned NOT NULL DEFAULT 0,
	`process_count` int NOT NULL DEFAULT 0,
	`sampled_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `resource_samples_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`key` varchar(100) NOT NULL,
	`value` text NOT NULL,
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `settings_key` PRIMARY KEY(`key`)
);
--> statement-breakpoint
ALTER TABLE `deployments` ADD CONSTRAINT `deployments_project_id_projects_id_fk` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `process_sessions` ADD CONSTRAINT `process_sessions_project_id_projects_id_fk` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `project_logs` ADD CONSTRAINT `project_logs_project_id_projects_id_fk` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `project_logs` ADD CONSTRAINT `project_logs_session_id_process_sessions_id_fk` FOREIGN KEY (`session_id`) REFERENCES `process_sessions`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `resource_samples` ADD CONSTRAINT `resource_samples_project_id_projects_id_fk` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX `auth_sessions_expires_idx` ON `auth_sessions` (`expires_at`);--> statement-breakpoint
CREATE INDEX `deployments_project_started_idx` ON `deployments` (`project_id`,`started_at`);--> statement-breakpoint
CREATE INDEX `deployments_status_idx` ON `deployments` (`status`);--> statement-breakpoint
CREATE INDEX `process_sessions_project_started_idx` ON `process_sessions` (`project_id`,`started_at`);--> statement-breakpoint
CREATE INDEX `process_sessions_status_idx` ON `process_sessions` (`status`);--> statement-breakpoint
CREATE INDEX `project_logs_project_timestamp_idx` ON `project_logs` (`project_id`,`timestamp`);--> statement-breakpoint
CREATE INDEX `project_logs_session_idx` ON `project_logs` (`session_id`);--> statement-breakpoint
CREATE INDEX `projects_desired_state_idx` ON `projects` (`desired_state`);--> statement-breakpoint
CREATE INDEX `resource_samples_project_time_idx` ON `resource_samples` (`project_id`,`sampled_at`);