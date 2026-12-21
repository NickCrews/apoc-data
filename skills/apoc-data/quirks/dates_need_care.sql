-- report_year is not the transaction's year, and some dates are typos.
--
-- report_year is the reporting year the report belongs to. A Year End Report
-- covers a period that runs into February of the next year, and a report can
-- include older transactions, so many rows' date falls in a different year.
-- A handful of dates are data-entry errors (years like 1934 or 3015).
--
-- Workaround: filter on date when asking when money moved, on report_year when
-- asking what a report covered, and bound date to a plausible range.
SELECT
    count(*) FILTER (year(date) <> report_year) AS income_rows_dated_outside_report_year,
    avg((year(date) <> report_year)::int) AS share_dated_outside_report_year,
    count(*) FILTER (date < DATE '2000-01-01' OR date > submitted + INTERVAL 1 YEAR) AS implausible_dates,
    min(date) AS earliest_date,
    max(date) AS latest_date,
    share_dated_outside_report_year > 0.02 AND implausible_dates > 0 AS holds
FROM income;
