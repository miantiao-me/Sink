-- Keep FTS document keys independent of implicit rowids on links.
CREATE TABLE `link_search_keys` (
	`id` integer PRIMARY KEY NOT NULL,
	`slug` text NOT NULL UNIQUE
);
--> statement-breakpoint
CREATE VIRTUAL TABLE `link_search` USING fts5(
	slug, url, comment, content='', tokenize='trigram case_sensitive 1'
);
--> statement-breakpoint
INSERT INTO `link_search_keys` (`slug`) SELECT `slug` FROM `links`;
--> statement-breakpoint
INSERT INTO `link_search` (rowid, slug, url, comment)
SELECT k.id, lower(l.slug), lower(l.url), lower(l.comment)
FROM links l JOIN link_search_keys k ON k.slug = l.slug;
--> statement-breakpoint
CREATE TRIGGER `links_search_insert` AFTER INSERT ON `links` BEGIN
	INSERT INTO link_search_keys (slug) VALUES (new.slug);
	INSERT INTO link_search (rowid, slug, url, comment)
	VALUES (last_insert_rowid(), lower(new.slug), lower(new.url), lower(new.comment));
END;
--> statement-breakpoint
CREATE TRIGGER `links_search_update` AFTER UPDATE OF slug, url, comment ON `links`
WHEN old.slug IS NOT new.slug OR old.url IS NOT new.url OR old.comment IS NOT new.comment BEGIN
	INSERT INTO link_search (link_search, rowid, slug, url, comment)
	SELECT 'delete', id, lower(old.slug), lower(old.url), lower(old.comment)
	FROM link_search_keys WHERE slug = old.slug;
	UPDATE link_search_keys SET slug = new.slug WHERE slug = old.slug;
	INSERT INTO link_search (rowid, slug, url, comment)
	SELECT id, lower(new.slug), lower(new.url), lower(new.comment)
	FROM link_search_keys WHERE slug = new.slug;
END;
--> statement-breakpoint
CREATE TRIGGER `links_search_delete` AFTER DELETE ON `links` BEGIN
	INSERT INTO link_search (link_search, rowid, slug, url, comment)
	SELECT 'delete', id, lower(old.slug), lower(old.url), lower(old.comment)
	FROM link_search_keys WHERE slug = old.slug;
	DELETE FROM link_search_keys WHERE slug = old.slug;
END;
