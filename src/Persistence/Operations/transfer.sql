begin;
do $$ begin perform pg_advisory_xact_lock_shared(790433); end $$;
select project_id,revision as current_revision from projects where project_id=:'project' for update \gset
select backup_access(:'project',:'account',true) as permitted \gset
\if :permitted
\if :incoming
insert into project_jobs(id,project_id,owner_id,operation,input_revision,stage,options,result,progress,expires_at)
values(:'job',:'project',:'account',case when :'full'::boolean then 'backup' else 'configuration' end,
 :current_revision,'complete',jsonb_build_object('foreign',:'source'::text),
 convert_from(decode(:'report','base64'),'utf8')::jsonb,100,now()+interval '30 days');
\else
select id as package_id from project_jobs where id=:'job' and project_id=:'project' and verified_at is not null
 and stage='complete' and expires_at>now() and result->>'sha256'=:'checksum' for update \gset
\endif
insert into audit_entries(project_id,actor,action,resource,result,channel)
values(:'project',:'account',case when :'incoming'::boolean then 'backup.register' else 'backup.download' end,
 :'job',:'outcome','worker');
\else
do $$ begin raise exception 'forbidden'; end $$;
\endif
commit;
