begin isolation level repeatable read read only;
select (pg_temp.job()).project_id as pid, (pg_temp.job()).operation='backup' as full_copy \gset
select jsonb_build_object('type','project','value',jsonb_build_object(
 'source',project_id,'name',name,'slug',slug,'revision',revision,'cutoff',transaction_timestamp(),
 'schema',(select max(version) from schema_history),'full',:'full_copy'::boolean,
 'release',:'release','audit',(select max(id) from audit_entries where project_id=:'pid'),
 'members',(select jsonb_agg(jsonb_build_object('role',role,'name',u.name))
  from memberships m join users u on u.id=m.user_id where project_id=:'pid')
 )) from projects where project_id=:'pid';
select jsonb_build_object('type','datasets','value',to_jsonb(x)) from datasets x
 where x.project_id=:'pid';
select jsonb_build_object('type','dataset_schemas','value',to_jsonb(x)) from dataset_schemas x
 where x.project_id=:'pid';
select jsonb_build_object('type','schema_fields','value',to_jsonb(x)) from schema_fields x
 where x.project_id=:'pid';
select jsonb_build_object('type','metrics','value',to_jsonb(x)) from metrics x
 where x.project_id=:'pid';
select jsonb_build_object('type','metric_versions','value',to_jsonb(x)) from metric_versions x
 where x.project_id=:'pid';
select jsonb_build_object('type','dashboards','value',to_jsonb(x)) from dashboards x
 where x.project_id=:'pid' and (:'full_copy'::boolean or x.published is not null);
select jsonb_build_object('type','dashboard_revisions','value',to_jsonb(x)) from dashboard_revisions x
 where x.project_id=:'pid' and (:'full_copy'::boolean or exists(select from dashboards d
 where d.project_id=x.project_id and d.id=x.dashboard_id and d.published=x.revision));
select jsonb_build_object('type','widget_metrics','value',to_jsonb(x)) from widget_metrics x
 where x.project_id=:'pid' and (:'full_copy'::boolean or exists(select from dashboards d
 where d.project_id=x.project_id and d.id=x.dashboard_id and d.published=x.revision));
select jsonb_build_object('type','import_batches','value',to_jsonb(x)) from import_batches x
 where x.project_id=:'pid' and :'full_copy'::boolean;
select jsonb_build_object('type','observations','value',to_jsonb(x)) from observations x
 where x.project_id=:'pid' and :'full_copy'::boolean;
select jsonb_build_object('type','reference','value',jsonb_build_object('id',dataset_id,'count',count(*),
 'first',min(observed_at),'last',max(observed_at)))
 from observations where project_id=:'pid' and :'full_copy'::boolean group by dataset_id;
select jsonb_build_object('type','sum','value',jsonb_build_object('id',dataset_id,'key',f.key,
 'sum',sum((f.value->>'Text')::numeric)::text,'count',count(*)))
 from observations o cross join lateral jsonb_each(payload) f
 where o.project_id=:'pid' and f.value->>'Kind'='number' and :'full_copy'::boolean group by dataset_id,f.key;
commit;
