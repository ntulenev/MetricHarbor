with failed as (
 update project_jobs set stage='failed',updated_at=now(),lease=null,deadline=null,
 result=jsonb_build_object('error', 'Check source, storage, permissions and revision. Retry after correction.')
 where id=:'job' and lease=:'lease' returning *
)
insert into audit_entries(project_id,actor,action,resource,result,channel)
select project_id,owner_id::text,operation||'.failed',id::text,'failed','worker' from failed;
