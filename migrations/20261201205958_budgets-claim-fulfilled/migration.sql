ALTER TABLE `budgets_claims` ADD `fulfilled_minor` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
-- Claims already approved on a request: each fulfilled what was left of it, in the order they were decided.
UPDATE `budgets_claims` SET `fulfilled_minor` = max(0, min(`approved_minor`,
  (SELECT r.`fulfilled_minor` FROM `budgets_spending_requests` r WHERE r.`id` = `budgets_claims`.`request_id`)
  - coalesce((SELECT sum(o.`approved_minor`) FROM `budgets_claims` o WHERE o.`request_id` = `budgets_claims`.`request_id` AND o.`state` IN ('approved', 'paid')
      AND (coalesce(o.`decided_at`, 0) < coalesce(`budgets_claims`.`decided_at`, 0) OR (coalesce(o.`decided_at`, 0) = coalesce(`budgets_claims`.`decided_at`, 0) AND o.`id` < `budgets_claims`.`id`))), 0)))
WHERE `request_id` IS NOT NULL AND `state` IN ('approved', 'paid') AND `approved_minor` IS NOT NULL;
