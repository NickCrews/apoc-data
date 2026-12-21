-- The same contributor or payee is spelled several ways.
--
-- Names are typed by hand, by each filer, on each report: stray spaces
-- ("Church , Josh"), case, punctuation, initials, nicknames and typos all vary.
-- Grouping by the raw name undercounts a donor's total and overcounts the
-- number of donors.
--
-- Workaround: group on a normalized name at minimum, e.g.
--     upper(regexp_replace(concat_ws(',', last_business_name, first_name), '[^A-Za-z]', '', 'g'))
-- and consider address or employer to tell apart people who share a name,
-- and fuzzy matching for the rest. Say how you grouped.
--
-- Evidence: distinct raw names in income that collapse under that normalization
-- alone, before any fuzzy matching.
WITH names AS (
    SELECT DISTINCT last_business_name, first_name,
           upper(regexp_replace(concat_ws(',', last_business_name, first_name), '[^A-Za-z]', '', 'g')) AS normalized
    FROM income
)
SELECT count(*) AS distinct_raw_names,
       count(DISTINCT normalized) AS distinct_normalized_names,
       1 - distinct_normalized_names / distinct_raw_names AS share_collapsed,
       share_collapsed > 0.02 AS holds
FROM names;
