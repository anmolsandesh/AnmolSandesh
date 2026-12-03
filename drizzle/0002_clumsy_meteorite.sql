ALTER TABLE `users` ADD `google_sub` varchar(128);--> statement-breakpoint
ALTER TABLE `users` ADD `email_verified_at` datetime(3);--> statement-breakpoint
ALTER TABLE `users` ADD CONSTRAINT `uq_users_google_sub` UNIQUE(`google_sub`);