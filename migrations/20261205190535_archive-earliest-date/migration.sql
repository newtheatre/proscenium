-- public-site.archive.from-year (a year) became public-site.archive.from (a day): a year reads as its 1 January; none stays none.
INSERT OR IGNORE INTO `core_settings` (`key`, `value`, `updated_at`, `updated_by`)
SELECT 'public-site.archive.from', json_quote(printf('%04d-01-01', CAST(`value` AS INTEGER))), `updated_at`, `updated_by`
FROM `core_settings`
WHERE `key` = 'public-site.archive.from-year' AND `value` GLOB '[0-9]*' AND CAST(`value` AS INTEGER) BETWEEN 1 AND 9999;--> statement-breakpoint
DELETE FROM `core_settings` WHERE `key` = 'public-site.archive.from-year';
