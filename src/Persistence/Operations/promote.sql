-- Reauthorize immediately before making the destination visible.
do $$ begin perform pg_advisory_xact_lock_shared(790433); end $$;
select project_id as locked from projects where project_id=(select project_id from project_jobs where id=:'job')
 for update \gset
select id as owned from project_jobs where id=:'job' and lease=:'lease' for update \gset
do $$
declare j project_jobs:=pg_temp.job(); src project_jobs; target uuid:=current_setting('harbor.target')::uuid;
begin
 select * into strict src from project_jobs where id=(j.options->>'source')::uuid and verified_at is not null
   and stage='complete' for update;
 update project_jobs set stage='complete',lease=null,deadline=null,progress=100,updated_at=now(),
 result=jsonb_build_object('project',target,'source',src.id,'audit',(select v->>'audit' from parts where kind='project'),
   'mapping',(select jsonb_object_agg(original,replacement) from mapping where original in
       (select (v->>'id')::uuid from parts where kind in ('datasets','metrics','dashboards'))),
   'proposedMembers',(select v->'members' from parts where kind='project'))
 where id=j.id;
 insert into audit_entries(project_id,actor,action,resource,result,channel)
 values(j.project_id,j.owner_id::text,'recover.complete',target::text,'ok','worker');
end $$;
commit;
