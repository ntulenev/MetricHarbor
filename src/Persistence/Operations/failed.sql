begin;
select project_id as locked from projects where project_id=(select project_id from project_jobs where id=:'job')
 for update \gset
with failed as (
 update project_jobs set stage='failed',updated_at=now(),lease=null,deadline=null,
 result=jsonb_build_object('error', 'Check source, storage, permissions and revision. Retry after correction.')
 where id=:'job' and lease=:'lease' returning *
), suspend as (
 update project_jobs j set verified_at=null,verification_failed_at=clock_timestamp()
 from failed f where f.operation='verify' and j.id=(f.options->>'source')::uuid
 and j.project_id=f.project_id and j.stage='complete'
), retry as (
 update backup_schedules s set due=least(s.due,now()+interval '1 hour')
 from failed f where s.project_id=f.project_id and s.owner_id=f.owner_id
 and (f.options->>'scheduled'='true' or (f.operation='verify' and exists(
  select from project_jobs j where j.id=(f.options->>'source')::uuid and j.options->>'scheduled'='true')))
)
insert into audit_entries(project_id,actor,action,resource,result,channel)
select project_id,owner_id::text,operation||'.failed',id::text,'failed','worker' from failed;
commit;
