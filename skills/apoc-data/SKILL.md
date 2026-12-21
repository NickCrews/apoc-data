---
name: apoc-data
description: Query and analyze Alaska campaign finance data from the Alaska Public Offices Commission (APOC) -- contributions, expenditures, filed reports, debts and registrations for Alaska candidates, PACs and groups, as Parquet over HTTPS with DuckDB. Use for any question about Alaska political donations, campaign fundraising or spending, donors, PACs or APOC filings. Covers the data's traps (in-kind gifts split across tables, 24 Hour Reports counted twice, filers renamed mid-cycle, report totals that don't chain) that otherwise give confident wrong answers.
---

# Alaska Campaign Finance Data (APOC)

Every contribution, expenditure, debt and registration reported to the Alaska
Public Offices Commission, rescraped from the state's site daily and
republished at https://nickcrews.github.io/apoc-data/ as typed Parquet and as APOC's raw
CSVs. No key, no rate limit.

## Getting at the data

Query the Parquet directly over HTTPS with DuckDB, which fetches only the
columns and row groups a query touches:

    SELECT filer_name, sum(amount) AS raised
    FROM 'https://nickcrews.github.io/apoc-data/data/income.parquet'
    WHERE report_year = 2024
    GROUP BY 1
    ORDER BY raised DESC
    LIMIT 10;

[views.sql](views.sql), next to this file, defines a view per table under the
names below, so queries can say `FROM income` instead of the URL. Every
query in [quirks/](quirks/) assumes it has run. From the DuckDB CLI:

    cat views.sql quirks/in_kind_split_across_tables.sql | duckdb

or from Python, `con.execute(open("views.sql").read())`, then query `con`.

If you can't reach the network, ask the person you're working for for

    https://nickcrews.github.io/apoc-data/apoc-csvs.zip

Do not answer from memory and do not estimate anything.

## Tables

- campaign_form — One row per filed report: totals for cash on hand, income, expenses and debt over a reporting period.
  https://nickcrews.github.io/apoc-data/data/campaign_form.parquet
- candidate_registration — Candidates who registered to run, with their committee, treasurer and contact details.
  https://nickcrews.github.io/apoc-data/data/candidate_registration.parquet
- debt — Outstanding debts a campaign or group reported owing.
  https://nickcrews.github.io/apoc-data/data/debt.parquet
- entity_registration — Registered entities, such as independent expenditure groups.
  https://nickcrews.github.io/apoc-data/data/entity_registration.parquet
- expenditures — Every expenditure reported to APOC: who was paid, how much, and what for.
  https://nickcrews.github.io/apoc-data/data/expenditures.parquet
- group_registration — Registered PACs, political parties and other groups.
  https://nickcrews.github.io/apoc-data/data/group_registration.parquet
- income — Every contribution reported to APOC: who gave, how much, and to which candidate or group.
  https://nickcrews.github.io/apoc-data/data/income.parquet
- letter_of_intent — Letters of intent filed by people considering a run for office.
  https://nickcrews.github.io/apoc-data/data/letter_of_intent.parquet

For columns, types, row counts and date ranges, read
https://nickcrews.github.io/apoc-data/data/manifest.json, or run `DESCRIBE income` after views.sql.

## Things to know before you trust an answer

Each of these points at a query in [quirks/](quirks/). Its header comment
states the claim and the workaround; running it shows the evidence, ending in
a `holds` column that is true while the claim is. They're run against every
release, so if one has stopped holding here, that's news: say so.

When an answer depends on one of these, run the query rather than trusting the
summary, and tell the person which workaround you applied.

- Money columns are decimal amounts. Negative amounts are refunds or
  corrections.
- filer_name is the candidate or group that filed the report. In income and
  expenditures, last_business_name/first_name are the other party: the donor
  for income, the payee for expenditures.
- In-kind (payment_type = 'Non-Monetary') contributions are split between
  the two tables: each lands in only one of income or expenditures, so
  income alone undercounts what a campaign raised and won't match the report's
  total_income. To count every in-kind gift as income, UNION ALL BY NAME the
  income table with the Non-Monetary rows of expenditures; do the reverse for
  spending.
  Evidence: quirks/in_kind_split_across_tables.sql
- Transactions in 24 Hour Reports are re-reported in the filer's next
  regular report, so leave report_type LIKE '24 Hour%' out of totals.
  Evidence: quirks/twenty_four_hour_reports_repeat.sql
- report_type is sometimes NULL, and `report_type NOT LIKE '24 Hour%'`
  silently drops those rows. Write
  `coalesce(report_type, '') NOT LIKE '24 Hour%'`.
  Evidence: quirks/null_report_type.sql
- A filer can change its name mid-cycle: a candidate for governor who picks a
  running mate goes from "Dave Bronson" to "Dave Bronson / Josh Church", and
  there is no filer ID. Map the names that belong together before grouping by
  filer.
  Evidence: quirks/filer_renamed_mid_cycle.sql
- campaign_form's summary numbers are consistent within a report but don't
  chain between reports: closing cash often isn't the next report's beginning
  cash. Don't build a running balance by chaining reports; say which report a
  total came from.
  Evidence: quirks/report_totals_dont_chain.sql
- campaign_form has no unique key and some exact duplicate rows, so
  SELECT DISTINCT * EXCLUDE (result) before summing it, and watch for fan-out
  when joining to it on (name, report_type, report_year, submitted). Amended
  reports replace their originals, so there's no superseded version to filter.
  Evidence: quirks/campaign_form_has_no_key.sql
- The same person or business is often spelled several different ways, so
  grouping by name alone undercounts. Group on a normalized name at least, and
  consider fuzzy matching.
  Evidence: quirks/names_spelled_many_ways.sql
- Most income rows are small payroll deductions to union and employee PACs,
  so counting rows isn't counting donors or donations.
  Evidence: quirks/payroll_deduction_dominates_row_counts.sql
- report_year is the reporting year, which is often not the year the
  transaction happened — use the date column for that. A few dates are
  data-entry typos (years like 1934 or 3015).
  Evidence: quirks/dates_need_care.sql

## Working from the CSVs instead

- Every column is text, under APOC's own headers. Rename them to
  the lowercase names in the manifest, which is what everything here calls them.
- Money looks like "$1,234.56", with negatives in parentheses: "($1,234.56)".
  Strip the "$" and the commas, and turn a wrapping "(...)" into a minus sign.
- Dates are M/D/YYYY with no zero padding.
- Some files have a literal "--------" column separating the transaction's own
  fields from the fields describing the filer who reported it. Drop it. A
  header can repeat on either side of it — the one after the separator is the
  filer's.
- income.csv is far bigger than the rest. If it's too much to load whole,
  read it in chunks or with a library that streams (polars or duckdb rather
  than pandas defaults), or answer from the smaller tables and say which
  ones you used.

## More

- [llms.txt](https://nickcrews.github.io/apoc-data/llms.txt): this guide as a web page
- [Interactive explorer](https://nickcrews.github.io/apoc-data/): the same data as a browser dashboard, with a SQL editor
- [Source repository](https://github.com/NickCrews/apoc-data): the scraper, the converter, and the tests that run these quirks
- [APOC's own site](https://aws.state.ak.us/ApocReports/Campaign/): where this is scraped from, and the authority if the two ever disagree
