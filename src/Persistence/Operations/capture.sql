begin isolation level repeatable read read only;
select (pg_temp.job()).project_id as pid, (pg_temp.job()).operation='backup' as full_copy \gset
select coalesce((pg_temp.job()).options->>'dashboard','') as only_board \gset
set local time zone 'UTC';
select jsonb_build_object('type','project','value',jsonb_build_object(
 'sources',(select jsonb_object_agg(id,source_state(project_id,id)) from datasets
     where project_id=:'pid' and :'full_copy'::boolean),
 'format',2,'preferences',preferences-'request','source',project_id,'name',name,'slug',slug,'revision',revision,'cutoff',transaction_timestamp(),
 'scope',jsonb_build_object('project',name,'selection',
   case when :'full_copy'::boolean then 'full' when :'only_board'='' then 'all' else 'dashboard' end,
   'dashboard',nullif(:'only_board',''),'name',(select r.definition#>>'{Design,Name}'
    from dashboard_revisions r join dashboards d on d.project_id=r.project_id and d.id=r.dashboard_id
    and d.published=r.revision where d.project_id=:'pid' and d.id=nullif(:'only_board','')::uuid)),
 'schema',(select max(version) from schema_history),'full',:'full_copy'::boolean,
 'release',:'release','audit',(select max(id) from audit_entries where project_id=:'pid'),
 'members',case when :'full_copy'::boolean then (select jsonb_agg(jsonb_build_object('role',role,'name',u.name))
  from memberships m join users u on u.id=m.user_id where project_id=:'pid') else '[]'::jsonb end
 )) from projects where project_id=:'pid';
select jsonb_build_object('type','datasets','value',to_jsonb(x)) from datasets x
 where x.project_id=:'pid' and (:'only_board'='' or x.id in (select dataset_id from metric_versions where project_id=:'pid' and metric_id in (select w.metric_id from widget_metrics w join dashboards b
  on b.project_id=w.project_id and b.id=w.dashboard_id and b.published=w.revision
  where w.project_id=:'pid' and b.id=nullif(:'only_board','')::uuid)));
select jsonb_build_object('type','dataset_schemas','value',to_jsonb(x)) from dataset_schemas x
 where x.project_id=:'pid' and (:'only_board'='' or x.dataset_id in (select dataset_id from metric_versions where project_id=:'pid' and metric_id in (select w.metric_id from widget_metrics w join dashboards b
  on b.project_id=w.project_id and b.id=w.dashboard_id and b.published=w.revision
  where w.project_id=:'pid' and b.id=nullif(:'only_board','')::uuid)));
select jsonb_build_object('type','schema_fields','value',to_jsonb(x)) from schema_fields x
 where x.project_id=:'pid' and (:'only_board'='' or x.dataset_id in (select dataset_id from metric_versions where project_id=:'pid' and metric_id in (select w.metric_id from widget_metrics w join dashboards b
  on b.project_id=w.project_id and b.id=w.dashboard_id and b.published=w.revision
  where w.project_id=:'pid' and b.id=nullif(:'only_board','')::uuid)));
select jsonb_build_object('type','metrics','value',to_jsonb(x)) from metrics x
 where x.project_id=:'pid' and (:'only_board'='' or x.id in (select w.metric_id from widget_metrics w join dashboards b
  on b.project_id=w.project_id and b.id=w.dashboard_id and b.published=w.revision
  where w.project_id=:'pid' and b.id=nullif(:'only_board','')::uuid));
select jsonb_build_object('type','metric_versions','value',to_jsonb(x)) from metric_versions x
 where x.project_id=:'pid' and (:'only_board'='' or x.metric_id in (select w.metric_id from widget_metrics w join dashboards b
  on b.project_id=w.project_id and b.id=w.dashboard_id and b.published=w.revision
  where w.project_id=:'pid' and b.id=nullif(:'only_board','')::uuid));
select jsonb_build_object('type','dashboards','value',to_jsonb(x)) from dashboards x
 where x.project_id=:'pid' and (:'only_board'='' or x.id=nullif(:'only_board','')::uuid) and (:'full_copy'::boolean or x.published is not null);
select jsonb_build_object('type','dashboard_revisions','value',to_jsonb(x)) from dashboard_revisions x
 where x.project_id=:'pid' and (:'only_board'='' or x.dashboard_id=nullif(:'only_board','')::uuid) and (:'full_copy'::boolean or exists(select from dashboards d
 where d.project_id=x.project_id and d.id=x.dashboard_id and d.published=x.revision));
select jsonb_build_object('type','widget_metrics','value',to_jsonb(x)) from widget_metrics x
 where x.project_id=:'pid' and (:'only_board'='' or x.dashboard_id=nullif(:'only_board','')::uuid) and (:'full_copy'::boolean or exists(select from dashboards d
 where d.project_id=x.project_id and d.id=x.dashboard_id and d.published=x.revision));
select jsonb_build_object('type','import_batches','value',to_jsonb(x)) from import_batches x
 where x.project_id=:'pid' and :'full_copy'::boolean;
\if :{?measure_capture}
select extract(epoch from clock_timestamp()-transaction_timestamp())*1000 as metadata_ms \gset
\endif
select jsonb_build_object('type','observations','value',to_jsonb(x)) from observations x
 where x.project_id=:'pid' and :'full_copy'::boolean;
\if :{?measure_capture}
select extract(epoch from clock_timestamp()-transaction_timestamp())*1000 as rows_ms \gset
\endif
select jsonb_build_object('type','reference','value',jsonb_build_object('id',dataset_id,'count',count(*),
 'first',min(observed_at),'last',max(observed_at)))
 from observations where project_id=:'pid' and :'full_copy'::boolean group by dataset_id;
select jsonb_build_object('type','sum','value',jsonb_build_object('id',dataset_id,'key',f.key,
 'sum',sum((f.value->>'Text')::numeric)::text,'count',count(*)))
 from observations o cross join lateral jsonb_each(payload) f
 where o.project_id=:'pid' and f.value->>'Kind'='number' and :'full_copy'::boolean group by dataset_id,f.key;
select jsonb_build_object('type','buckets','value',to_jsonb(q)) from (
select d.id,coalesce(jsonb_object_agg(f.code,jsonb_build_array(f.missing,f.empty))
  filter(where f.code is not null),'{}') as values_by_field
from datasets d left join lateral (
  select s.code,count(*) filter(where o.id is not null and
    (not (o.payload ? s.code) or o.payload->s.code->>'Kind'='null')) as missing,
    count(*) filter(where o.payload->s.code->>'Text'='') as empty
  from schema_fields s left join observations o on o.project_id=d.project_id and o.dataset_id=d.id
  where s.project_id=d.project_id and s.dataset_id=d.id and s.version=(d.definition->>'Version')::int
  group by s.code
) f on true
where d.project_id=:'pid' and :'full_copy'::boolean group by d.id
) q;
\if :{?measure_capture}
select extract(epoch from clock_timestamp()-transaction_timestamp())*1000 as held_ms \gset
\warn capture-timing :metadata_ms :rows_ms :held_ms
\endif
commit;
