-- Read-only preflight for labels stored by older workspace versions.
-- Count supplementary characters as two UTF-16 code units, as in Label.Require.
with labels as (
    select project_id, id as dataset_id, revision, f#>>'{Id,Value}' as field_id,
        f->>'Name' as label
    from datasets cross join lateral jsonb_array_elements(definition->'Fields') f
)
select project_id, dataset_id, revision, field_id
from labels
where label is null
   or btrim(label, U&'\0009\000A\000B\000C\000D\0020\0085\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000') = ''
   or length(label) + regexp_count(label, U&'[\+010000-\+10FFFF]') > 160
order by project_id, dataset_id, field_id;
