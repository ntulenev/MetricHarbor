begin;
do $$ begin perform pg_advisory_xact_lock(790435); end $$;
with due as (
 update backup_schedules s set due=now()+make_interval(days=>s.days)
 where s.due<=now() and backup_access(s.project_id,s.owner_id,true)
 and not exists(select from project_jobs j where j.project_id=s.project_id and j.stage in ('working','queued'))
 returning *
)
insert into project_jobs(id,project_id,owner_id,operation,input_revision,options)
select gen_random_uuid(),project_id,owner_id,'backup',revision,'{"scheduled":true}' from due join projects using(project_id);
with pick as (
 select id from project_jobs where operation in ('backup','configuration','verify','recover','expire')
 and (stage='queued' or (stage='working' and deadline<now()))
 order by created_at limit 1 for update skip locked
)
update project_jobs j set stage='working',lease=gen_random_uuid(),deadline=now()+interval '10 minutes',
 started_at=clock_timestamp(),attempt=attempt+1,updated_at=now(),progress=1 from pick where pick.id=j.id
 returning to_jsonb(j);
commit;
