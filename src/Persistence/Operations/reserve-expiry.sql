begin;
do $$ begin perform pg_advisory_xact_lock_shared(790433); end $$;
select project_id as locked from projects where project_id=(select project_id from project_jobs where id=:'job')
 for update \gset
select (pg_temp.job()).id as locked_job \gset
select id as owned from project_jobs where id=:'job' and lease=:'lease' for update \gset
select id as package from project_jobs where id=((pg_temp.job()).options->>'source')::uuid for update \gset
update project_jobs j set stage='removing',options=options||jsonb_build_object('removal',:'job'::text)
 where id=:'package' and (last_verified_at is null or (
 replacement_point(j)=nullif(:'replacement','')::uuid and exists (
   select from project_jobs where id=nullif(:'replacement','')::uuid and result->>'sha256'=:'checksum')))
 returning id;
commit;
