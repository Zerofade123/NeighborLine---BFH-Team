CREATE TABLE `listings` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`name` text NOT NULL,
	`title` text NOT NULL,
	`description` text NOT NULL,
	`category` text NOT NULL,
	`kind` text NOT NULL,
	`condition` text NOT NULL,
	`area` text NOT NULL,
	`pickup` text NOT NULL,
	`photos` text DEFAULT '[]' NOT NULL,
	`status` text DEFAULT 'available' NOT NULL,
	`recipient_id` text,
	`handoff_notes` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "listing_status_valid" CHECK("listings"."status" in ('available','reserved','given')),
	CONSTRAINT "listing_kind_valid" CHECK("listings"."kind" in ('offer','request','time'))
);
--> statement-breakpoint
CREATE INDEX `listings_public_status` ON `listings` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `listings_owner` ON `listings` (`owner_id`);--> statement-breakpoint
CREATE TABLE `pledges` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`target` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `requests` (
	`id` text PRIMARY KEY NOT NULL,
	`listing_id` text NOT NULL,
	`requester_id` text NOT NULL,
	`name` text NOT NULL,
	`message` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`listing_id`) REFERENCES `listings`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `one_request_per_person` ON `requests` (`listing_id`,`requester_id`);