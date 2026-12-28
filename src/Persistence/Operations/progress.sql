select (pg_temp.job()).id as active \gset
update project_jobs set updated_at=now(),deadline=now()+interval '10 minutes',
 progress=least(90,progress+5) where id=:'job' and lease=:'lease' returning id;
