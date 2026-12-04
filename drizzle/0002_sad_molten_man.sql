CREATE TABLE `call_jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`listing_id` text NOT NULL,
	`need_id` text NOT NULL,
	`giver_id` text NOT NULL,
	`recipient_id` text NOT NULL,
	`score` integer NOT NULL,
	`match_reason` text NOT NULL,
	`status` text DEFAULT 'queued' NOT NULL,
	`provider_call_id` text,
	`control_cipher` text,
	`attempts` integer DEFAULT 0 NOT NULL,
	`hold_until` integer,
	`decision` text,
	`outcome` text,
	`transfer_started_at` integer,
	`ended_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`listing_id`) REFERENCES `listings`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`need_id`) REFERENCES `needs`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `call_jobs_pair` ON `call_jobs` (`listing_id`,`need_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `call_jobs_provider` ON `call_jobs` (`provider_call_id`);--> statement-breakpoint
CREATE INDEX `call_jobs_dispatch` ON `call_jobs` (`status`,`score`,`created_at`);--> statement-breakpoint
CREATE INDEX `call_jobs_recipient` ON `call_jobs` (`recipient_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `phone_profiles` (
	`user_id` text PRIMARY KEY NOT NULL,
	`first_name` text NOT NULL,
	`phone_cipher` text,
	`verified_at` integer,
	`last_called_at` integer,
	`pending_cipher` text,
	`verification_started_at` integer,
	`verification_count` integer DEFAULT 0 NOT NULL,
	`verification_day` integer DEFAULT 0 NOT NULL,
	`code_attempts` integer DEFAULT 0 NOT NULL,
	`recipient_consent` integer DEFAULT 0 NOT NULL,
	`giver_consent` integer DEFAULT 0 NOT NULL,
	`paused` integer DEFAULT 1 NOT NULL,
	`consent_at` integer,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `listings` ADD `call_opt_in` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `needs` ADD `area` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `needs` ADD `description` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `needs` ADD `call_opt_in` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `needs` ADD `source_listing_id` text;