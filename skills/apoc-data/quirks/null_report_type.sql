-- Some rows have a NULL report_type, and `report_type NOT LIKE ...` silently
-- drops them.
--
-- In SQL, NULL NOT LIKE '24 Hour%' is NULL, not true, so the obvious filter for
-- leaving out 24 Hour Reports also throws away every row with no report type.
--
-- Workaround: WHERE coalesce(report_type, '') NOT LIKE '24 Hour%'
--
-- Evidence: how many income rows, and dollars, the naive filter loses.
SELECT count(*) FILTER (report_type IS NULL) AS income_rows_with_null_report_type,
       sum(amount) FILTER (report_type IS NULL) AS dollars_with_null_report_type,
       count(*) FILTER (coalesce(report_type, '') NOT LIKE '24 Hour%')
         - count(*) FILTER (report_type NOT LIKE '24 Hour%') AS rows_dropped_by_naive_filter,
       rows_dropped_by_naive_filter > 0 AS holds
FROM income;
