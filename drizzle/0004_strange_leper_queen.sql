CREATE TABLE `profiles` (
	`user_id` text PRIMARY KEY NOT NULL,
	`area` text NOT NULL,
	`radius_miles` integer DEFAULT 0 NOT NULL,
	`updated_at` integer NOT NULL
);
