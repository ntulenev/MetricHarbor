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
      update project_jobs set verified_at=now() where id=src.id;
    else
      if src.verified_at is not null and not exists(select from project_jobs where project_id=j.project_id
        and operation=src.operation and id<>src.id and verified_at is not null and stage='complete'
        and expires_at>now()) then raise exception 'last verified point'; end if;
      update project_jobs set stage='expired', updated_at=now() where id=src.id;
    end if;
 end if;
 update project_jobs set stage='complete', lease=null,deadline=null,progress=100,updated_at=now(),result=data,
 expires_at=case when operation in ('backup','configuration') then now()+interval '30 days' end where id=j.id;
 insert into audit_entries(project_id,actor,action,resource,result,channel)
 values(j.project_id,j.owner_id::text,j.operation||'.complete',j.id::text,'ok','worker');
end $$;
commit;
