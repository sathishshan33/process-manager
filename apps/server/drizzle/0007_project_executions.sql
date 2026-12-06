ALTER TABLE `projects` ADD `executions` longtext;
--> statement-breakpoint
UPDATE `projects`
SET `executions` = CONCAT(
  '[',
  CONCAT_WS(',',
    IF(`install_command` IS NOT NULL AND TRIM(`install_command`) <> '',
      CONCAT('{"id":"', UUID(), '","label":"Install","command":', JSON_QUOTE(`install_command`), ',"runner":false}'),
      NULL),
    IF(`build_command` IS NOT NULL AND TRIM(`build_command`) <> '',
      CONCAT('{"id":"', UUID(), '","label":"Build","command":', JSON_QUOTE(`build_command`), ',"runner":false}'),
      NULL),
    IF(`start_command` IS NOT NULL AND TRIM(`start_command`) <> '',
      CONCAT('{"id":"', UUID(), '","label":"Start","command":', JSON_QUOTE(`start_command`), ',"runner":true}'),
      NULL)
  ),
  ']'
);
--> statement-breakpoint
ALTER TABLE `projects` MODIFY `executions` longtext NOT NULL;
--> statement-breakpoint
ALTER TABLE `projects` DROP COLUMN `install_command`;
--> statement-breakpoint
ALTER TABLE `projects` DROP COLUMN `build_command`;
--> statement-breakpoint
ALTER TABLE `projects` DROP COLUMN `start_command`;
--> statement-breakpoint
ALTER TABLE `projects` DROP COLUMN `install_on_deploy`;
