-- campaign_form has no unique key, and contains exact duplicate rows.
--
-- The transaction tables point at their report by (filer_name, report_type,
-- report_year, submitted), matching campaign_form's (name, report_type,
-- report_year, submitted). Several forms can share that key, so a join from
-- income to campaign_form can multiply rows, and some forms appear twice
-- verbatim, so a sum over campaign_form can count a report twice. (result is
-- just the row number in the export, not an ID.)
--
-- Amendments, on the other hand, replace the original: once a report is
-- amended, the original is gone from every table, so there's no need to filter
-- out superseded versions.
--
-- Workaround: SELECT DISTINCT * EXCLUDE (result) FROM campaign_form before
-- summing it, and check for fan-out when joining to it.
WITH
keys AS (
    SELECT name, report_type, report_year, submitted, count(*) AS n
    FROM campaign_form GROUP BY ALL
),
amended AS (
    SELECT a.*, EXISTS (
        SELECT 1 FROM campaign_form o
        WHERE o.amending IS NULL
          AND o.name = a.name AND o.report_type = a.report_type
          AND o.report_year = a.report_year
          AND o.begin_date = a.begin_date AND o.end_date = a.end_date
    ) AS original_still_present
    FROM campaign_form a
    WHERE a.amending = 'Amendment'
      AND coalesce(a.report_type, '') NOT LIKE '24 Hour%'
),
stats AS (
    SELECT
        (SELECT count(*) FROM campaign_form)
          - (SELECT count(*) FROM (SELECT DISTINCT * EXCLUDE (result) FROM campaign_form))
          AS exact_duplicate_rows,
        (SELECT count(*) FROM keys WHERE n > 1) AS keys_shared_by_several_forms,
        (SELECT count(*) FROM amended) AS amended_reports,
        (SELECT avg(original_still_present::int) FROM amended) AS share_with_original_still_present
)
SELECT *,
    exact_duplicate_rows > 0
    AND keys_shared_by_several_forms > 0
    AND amended_reports >= 1000
    AND share_with_original_still_present < 0.05 AS holds
FROM stats;
