-- In-kind (Non-Monetary) contributions are split between the income and
-- expenditures tables.
--
-- On APOC's filed form, every in-kind gift is listed twice: once as income and
-- once as an expenditure. The export this data comes from puts each one in
-- exactly one of the two tables, with no visible rule for which. A report's
-- total_income on campaign_form counts all of them, so summing the income table
-- alone undercounts any report that has in-kind rows in expenditures, and the
-- same in reverse for total_expenditures.
--
-- Workaround: to count every in-kind gift as income, add the Non-Monetary rows
-- from expenditures (last_business_name/first_name there name the contributor,
-- purpose_of_expenditure holds the detail):
--
--     SELECT * FROM income
--     UNION ALL BY NAME
--     SELECT * REPLACE ('Income' AS transaction_type)
--     FROM expenditures WHERE payment_type = 'Non-Monetary'
--
-- For expenditure totals, do the reverse.
--
-- Evidence: for reports that have in-kind rows in the "other" table, compare
-- the form's total against the table sum with and without them.
WITH
forms AS (
    -- (name, report_type, report_year, submitted) is how the transaction tables
    -- point at a report. It is not unique, so keep only keys whose forms agree.
    SELECT name AS filer_name, report_type, report_year, submitted,
           any_value(total_income) AS form_income,
           any_value(total_expenditures) AS form_expenditures
    FROM campaign_form
    GROUP BY ALL
    HAVING count(DISTINCT (total_income, total_expenditures)) = 1
),
inc AS (
    SELECT filer_name, report_type, report_year, submitted,
           sum(amount) AS total,
           coalesce(sum(amount) FILTER (payment_type = 'Non-Monetary'), 0) AS in_kind
    FROM income GROUP BY ALL
),
exp AS (
    SELECT filer_name, report_type, report_year, submitted,
           sum(amount) AS total,
           coalesce(sum(amount) FILTER (payment_type = 'Non-Monetary'), 0) AS in_kind
    FROM expenditures GROUP BY ALL
),
reports AS (
    SELECT forms.*,
           coalesce(inc.total, 0) AS income_sum,
           coalesce(inc.in_kind, 0) AS income_in_kind,
           coalesce(exp.total, 0) AS expenditure_sum,
           coalesce(exp.in_kind, 0) AS expenditure_in_kind
    FROM forms
    LEFT JOIN inc USING (filer_name, report_type, report_year, submitted)
    LEFT JOIN exp USING (filer_name, report_type, report_year, submitted)
),
stats AS (
    SELECT
        count(*) FILTER (expenditure_in_kind <> 0) AS reports_with_in_kind_in_expenditures,
        avg((form_income = income_sum)::int) FILTER (expenditure_in_kind <> 0)
            AS income_matches_form_alone,
        avg((form_income = income_sum + expenditure_in_kind)::int) FILTER (expenditure_in_kind <> 0)
            AS income_matches_form_with_expenditure_in_kind,
        count(*) FILTER (income_in_kind <> 0) AS reports_with_in_kind_in_income,
        avg((form_expenditures = expenditure_sum)::int) FILTER (income_in_kind <> 0)
            AS expenditures_match_form_alone,
        avg((form_expenditures = expenditure_sum + income_in_kind)::int) FILTER (income_in_kind <> 0)
            AS expenditures_match_form_with_income_in_kind
    FROM reports
)
SELECT *,
    reports_with_in_kind_in_expenditures >= 100
    AND income_matches_form_alone < 0.05
    AND income_matches_form_with_expenditure_in_kind > 0.9
    AND expenditures_match_form_alone < 0.05
    AND expenditures_match_form_with_income_in_kind > 0.9 AS holds
FROM stats;
