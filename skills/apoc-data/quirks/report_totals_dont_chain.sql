-- A report's summary numbers are internally consistent, but they don't chain
-- from one report to the next.
--
-- Within one campaign_form row the arithmetic holds: closing cash is beginning
-- cash plus income minus expenditures, and the campaign-to-date totals are the
-- previous total plus this period. Across reports it doesn't: a report's
-- closing_cash_on_hand is often not the next report's beginning_cash_on_hand,
-- even when the next report's period starts the day after this one ends.
--
-- Workaround: don't reconstruct a running balance by chaining reports, and
-- don't expect a sum of total_income over a cycle to equal the last report's
-- campaign_income_total. Compute what you need from the transaction tables
-- (see in_kind_split_across_tables.sql), and if you quote a form's own total,
-- say which report it came from.
--
-- Evidence: the within-report identities, and the cross-report ones for
-- back-to-back reports by the same filer. Future Campaign Account and Public
-- Office Expense Term reports are separate accounts, so they are left out.
WITH
forms AS (
    SELECT DISTINCT * EXCLUDE (result)
    FROM campaign_form
    WHERE coalesce(report_type, '') NOT LIKE '24 Hour%'
      AND report_type NOT IN ('Future Campaign Account', 'Public Office Expense Term')
),
within AS (
    SELECT count(*) AS reports,
           avg((closing_cash_on_hand = beginning_cash_on_hand + total_income - total_expenditures
                AND campaign_income_total = previous_campaign_income + total_income
                AND campaign_expense_total = previous_campaign_expense + total_expenditures)::int)
               AS share_internally_consistent
    FROM forms
),
chained AS (
    SELECT *,
           lead(begin_date) OVER w AS next_begin_date,
           lead(beginning_cash_on_hand) OVER w AS next_beginning_cash
    FROM forms
    WINDOW w AS (PARTITION BY name ORDER BY end_date, submitted)
),
across AS (
    SELECT count(*) AS back_to_back_pairs,
           avg((closing_cash_on_hand = next_beginning_cash)::int) AS share_cash_carries_forward
    FROM chained
    WHERE next_begin_date = end_date + 1
)
SELECT *,
    share_internally_consistent > 0.99
    AND back_to_back_pairs >= 1000
    AND share_cash_carries_forward < 0.97 AS holds
FROM within, across;
