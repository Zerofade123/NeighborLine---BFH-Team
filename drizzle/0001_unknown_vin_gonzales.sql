CREATE TABLE `needs` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`title` text NOT NULL,
	`category` text NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`reserved_listing_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "need_status_valid" CHECK("needs"."status" in ('open','reserved','fulfilled','cancelled'))
);
--> statement-breakpoint
CREATE INDEX `needs_user` ON `needs` (`user_id`);--> statement-breakpoint
ALTER TABLE `listings` ADD `recipient_need_id` text;--> statement-breakpoint
ALTER TABLE `requests` ADD `need_id` text REFERENCES needs(id);--> statement-breakpoint
ALTER TABLE `requests` ADD `expires_at` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `requests` ADD `withdrawn` integer DEFAULT 0 NOT NULL;