select set_config('harbor.job', :'job', false) as job_id, set_config('harbor.lease', :'lease', false) as lease_id \gset
create or replace function pg_temp.job() returns project_jobs language plpgsql as $$
declare j project_jobs; src project_jobs; need boolean;
begin
 select * into strict j from project_jobs where id=current_setting('harbor.job')::uuid
   and lease=current_setting('harbor.lease')::uuid and deadline>clock_timestamp() and stage='working';
 need:=j.operation='backup';
 if j.operation in ('verify','recover','expire') then
    select * into strict src from project_jobs where id=(j.options->>'source')::uuid and project_id=j.project_id
        and (stage='complete' or (j.operation='expire' and stage='removing' and options->>'removal'=j.id::text)) and operation in ('backup','configuration')
        and (expires_at>clock_timestamp() or j.operation='expire');
    if j.operation='recover' and src.verified_at is null then raise exception 'Verification required'; end if;
   if j.operation='expire' and src.last_verified_at is not null and src.verified_at is null
      and replacement_point(src) is null then raise exception 'Replacement required'; end if;
   need:=src.operation='backup';
 end if;
 if not backup_access(j.project_id,j.owner_id,need)
    or (select revision from projects where project_id=j.project_id)<>j.input_revision
 then raise exception 'Permission or project revision changed'; end if;
 return j;
end $$;
