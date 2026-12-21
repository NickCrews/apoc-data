-- A filer can change its filer_name partway through a cycle.
--
-- The visible case: a candidate for governor files alone, then picks a running
-- mate and files under the joint ticket's name, e.g. "Dave Bronson" becomes
-- "Dave Bronson / Josh Church". Both names then hold the same campaign's money
-- within one report_year, so grouping by filer_name splits it in two. The
-- separator isn't consistent either: "A / B", "A/B" and "A/ B" all occur.
-- There is no filer ID column to join on instead.
--
-- Workaround: before grouping by filer, map the names that belong together onto
-- one, e.g. by trimming everything from the first "/" for a ticket, after
-- checking the result doesn't merge unrelated filers (some PAC names contain
-- "/" too).
--
-- Evidence: names that are another filer's name plus a "/..." suffix, within
-- the same report_year.
WITH
names AS (SELECT DISTINCT filer_name, report_year FROM income),
renamed AS (
    SELECT solo.report_year, solo.filer_name AS solo_name, ticket.filer_name AS ticket_name
    FROM names solo
    JOIN names ticket
      ON solo.report_year = ticket.report_year
     AND regexp_matches(ticket.filer_name, '^' || regexp_escape(solo.filer_name) || '\s*/')
)
SELECT count(*) AS renamed_filers,
       list(solo_name || ' -> ' || ticket_name || ' (' || report_year || ')' ORDER BY report_year DESC) AS examples,
       count(*) FILTER (ticket_name LIKE '%/%' AND ticket_name NOT LIKE '% / %') AS without_spaced_separator,
       renamed_filers >= 3 AS holds
FROM renamed;
