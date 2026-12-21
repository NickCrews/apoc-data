-- Transactions in 24 Hour Reports are reported again in the filer's next
-- regular report.
--
-- In the days before an election, large contributions must be reported within
-- 24 hours, each on its own 24 Hour Report. The same contribution then shows up again, as an ordinary row,
-- in the next scheduled report (Seven Day, Year End, ...). Summing every row
-- counts it twice.
--
-- Workaround: leave the 24 Hour reports out of totals. There are two such
-- report types, and report_type can be NULL (see null_report_type.sql), so:
--
--     WHERE coalesce(report_type, '') NOT LIKE '24 Hour%'
--
-- The only reason to keep them is to see a contribution before the regular
-- report that repeats it is filed, i.e. in the current cycle's last weeks.
--
-- Evidence: the share of 24 Hour rows that reappear in a later non-24-hour
-- report by the same filer, with the same date and amount. The two most recent
-- report years are left out, because their regular reports may not be filed yet.
WITH
rows AS (
    SELECT filer_name, report_year, submitted, date, amount,
           coalesce(report_type, '') LIKE '24 Hour%' AS is_24_hour
    FROM income
),
recent AS (SELECT max(report_year) - 1 AS since FROM rows WHERE report_year <= year(current_date)),
h AS (SELECT * FROM rows WHERE is_24_hour AND report_year < (SELECT since FROM recent)),
stats AS (
    SELECT count(*) AS rows_in_24_hour_reports,
           avg((EXISTS (
               SELECT 1 FROM rows r
               WHERE NOT r.is_24_hour
                 AND r.filer_name = h.filer_name
                 AND r.date = h.date
                 AND r.amount = h.amount
                 AND r.submitted >= h.submitted
           ))::int) AS share_reported_again
    FROM h
)
SELECT *, rows_in_24_hour_reports >= 1000 AND share_reported_again > 0.75 AS holds
FROM stats;
