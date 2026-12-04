ALTER TABLE `users` ADD `assigned_admin_id` char(36);--> statement-breakpoint
ALTER TABLE `users` ADD `avatar_url` varchar(500);--> statement-breakpoint
ALTER TABLE `articles` ADD `supporting_notes` text;--> statement-breakpoint
ALTER TABLE `articles` ADD `assigned_reviewer_id` char(36);--> statement-breakpoint
ALTER TABLE `users` ADD CONSTRAINT `users_assigned_admin_id_users_id_fk` FOREIGN KEY (`assigned_admin_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `articles` ADD CONSTRAINT `articles_assigned_reviewer_id_users_id_fk` FOREIGN KEY (`assigned_reviewer_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_users_assigned_admin` ON `users` (`assigned_admin_id`);--> statement-breakpoint
CREATE INDEX `idx_articles_reviewer` ON `articles` (`assigned_reviewer_id`,`workflow_status`);