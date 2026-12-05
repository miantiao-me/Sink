ALTER TABLE `links` ADD `domain` text;--> statement-breakpoint
CREATE INDEX `links_domain_idx` ON `links` (`domain`);