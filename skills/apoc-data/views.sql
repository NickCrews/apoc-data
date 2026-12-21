-- One view per table, over the published Parquet. Run this first; every file in
-- quirks/ refers to these names. DuckDB reads only the columns a query touches.
CREATE OR REPLACE VIEW campaign_form          AS FROM 'https://nickcrews.github.io/apoc-data/data/campaign_form.parquet';
CREATE OR REPLACE VIEW candidate_registration AS FROM 'https://nickcrews.github.io/apoc-data/data/candidate_registration.parquet';
CREATE OR REPLACE VIEW debt                   AS FROM 'https://nickcrews.github.io/apoc-data/data/debt.parquet';
CREATE OR REPLACE VIEW entity_registration    AS FROM 'https://nickcrews.github.io/apoc-data/data/entity_registration.parquet';
CREATE OR REPLACE VIEW expenditures           AS FROM 'https://nickcrews.github.io/apoc-data/data/expenditures.parquet';
CREATE OR REPLACE VIEW group_registration     AS FROM 'https://nickcrews.github.io/apoc-data/data/group_registration.parquet';
CREATE OR REPLACE VIEW income                 AS FROM 'https://nickcrews.github.io/apoc-data/data/income.parquet';
CREATE OR REPLACE VIEW letter_of_intent       AS FROM 'https://nickcrews.github.io/apoc-data/data/letter_of_intent.parquet';
