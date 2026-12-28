begin;
do $$ begin perform pg_advisory_xact_lock_shared(790433); end $$;
select project_id as locked from projects where project_id=(select project_id from project_jobs where id=:'job')
 for update \gset
select (pg_temp.job()).id as locked_job \gset
select id as owned from project_jobs where id=:'job' and lease=:'lease' for update \gset
select set_config('harbor.result',convert_from(decode(:'report','base64'),'utf8'),false) as report_json \gset
do $$
declare j project_jobs:=pg_temp.job(); src project_jobs; data jsonb:=current_setting('harbor.result')::jsonb;
begin
 if j.operation in ('verify','expire') then
    select * into strict src from project_jobs where id=(j.options->>'source')::uuid for update;
    if j.operation='verify' then
      if src.result->>'sha256' is distinct from data->>'sha256' then raise exception 'checksum mismatch'; end if;
      update project_jobs set verified_at=now(),last_verified_at=now(),verification_failed_at=null where id=src.id;
    else
      if src.stage<>'removing' or src.options->>'removal' is distinct from j.id::text then
         raise exception 'missing expiry reservation'; end if;
      update project_jobs set stage='expired', updated_at=now() where id=src.id;
    end if;
 end if;
 update project_jobs set stage='complete', lease=null,deadline=null,progress=100,updated_at=now(),result=data,
 expires_at=case when operation in ('backup','configuration') then now()+interval '30 days' end where id=j.id;
 if j.operation='backup' and j.options->>'scheduled'='true' then
    insert into project_jobs(id,project_id,owner_id,operation,input_revision,options)
    values(gen_random_uuid(),j.project_id,j.owner_id,'verify',j.input_revision,jsonb_build_object('source',j.id));
 end if;
 insert into audit_entries(project_id,actor,action,resource,result,channel)
 values(j.project_id,j.owner_id::text,j.operation||'.complete',j.id::text,'ok','worker');
end $$;
commit;
