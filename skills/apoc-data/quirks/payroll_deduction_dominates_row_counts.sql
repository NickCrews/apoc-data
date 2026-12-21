-- Most income rows are small payroll deductions, so row counts aren't donor
-- counts.
--
-- Union and employee PACs report every paycheck deduction as its own row. They
-- are the majority of income rows but a small share of the dollars, so "number
-- of contributions" is mostly a measure of a few PACs' payroll schedules.
--
-- Workaround: count distinct (normalized) contributors rather than rows, and
-- consider looking at payment_type = 'Payroll Deduction' separately.
SELECT
    avg((payment_type = 'Payroll Deduction')::int) AS share_of_rows,
    sum(amount) FILTER (payment_type = 'Payroll Deduction') / sum(amount) AS share_of_dollars,
    share_of_rows > 0.4 AND share_of_dollars < share_of_rows / 2 AS holds
FROM income;
