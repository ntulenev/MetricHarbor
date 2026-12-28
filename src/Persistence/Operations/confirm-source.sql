update project_jobs j set options=options||'{"removalSeen":true}'::jsonb
where j.id=(pg_temp.job()).id and j.lease=:'lease' and j.operation='expire'
 and exists(select from project_jobs src where src.project_id=j.project_id
   and src.id=(j.options->>'source')::uuid and src.stage='removing'
   and src.options->>'removal'=j.id::text)
returning j.id;
