CREATE TABLE `ballots` (
	`squad` text NOT NULL,
	`round` integer NOT NULL,
	`member` text NOT NULL,
	`name` text NOT NULL,
	`normalized` text NOT NULL,
	`answer` text NOT NULL,
	`rating` integer,
	`created` integer NOT NULL,
	PRIMARY KEY(`squad`, `round`, `member`),
	FOREIGN KEY (`squad`) REFERENCES `squads`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `unique_name` ON `ballots` (`squad`,`round`,`normalized`);--> statement-breakpoint
CREATE TABLE `matches` (
	`squad` text NOT NULL,
	`round` integer NOT NULL,
	`field` text NOT NULL,
	`photo` integer NOT NULL,
	`starts` integer NOT NULL,
	`zone` text NOT NULL,
	`capacity` integer NOT NULL,
	`joke` integer NOT NULL,
	`blue` integer,
	`white` integer,
	PRIMARY KEY(`squad`, `round`),
	FOREIGN KEY (`squad`) REFERENCES `squads`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `squads` (
	`id` text PRIMARY KEY NOT NULL,
	`manager` text NOT NULL,
	`title` text NOT NULL
);
