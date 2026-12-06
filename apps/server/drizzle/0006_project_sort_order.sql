ALTER TABLE `projects` ADD `sort_order` int DEFAULT 0 NOT NULL;
--> statement-breakpoint
CREATE INDEX `projects_sort_order_idx` ON `projects` (`sort_order`);