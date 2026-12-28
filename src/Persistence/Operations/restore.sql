create index transfer_kind on transfer ((doc->>'type'));
create temporary view parts as select doc->>'type' as kind,doc->'value' as v from transfer;
create temporary table mapping (original uuid primary key,replacement uuid default gen_random_uuid());
insert into mapping(original)
 select distinct value::uuid from (
  select jsonb_path_query(v->'definition','$.**.Value')#>>'{}' as value from parts
    where kind in ('datasets','dataset_schemas','metric_versions','dashboard_revisions')
  union all select v->>'source' from parts where kind='project'
  union all select v->>'batch_id' from parts where kind='import_batches'
 ) ids where value ~ '^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$';
create function pg_temp.remap(old text) returns uuid language sql stable strict as $$
 select replacement from mapping where original=old::uuid
$$;
create function pg_temp.rebind(v jsonb) returns jsonb language plpgsql stable as $$
begin
 if jsonb_typeof(v)='array' then
    return coalesce((select jsonb_agg(pg_temp.rebind(item) order by n)
      from jsonb_array_elements(v) with ordinality t(item,n)),'[]');
 elsif jsonb_typeof(v)='object' then
    if (v->>'Value') ~ '^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$' then
       return jsonb_build_object('Value',pg_temp.remap(v->>'Value'));
    end if;
    return coalesce((select jsonb_object_agg(k,pg_temp.rebind(x)) from jsonb_each(v) e(k,x)),'{}');
 end if;
 return v;
end $$;

begin;
set local statement_timeout='8min';
do $$
declare j project_jobs:=pg_temp.job(); meta jsonb; target uuid; all_rows boolean; src project_jobs;
begin
 select v into strict meta from parts where kind='project';
 select * into strict src from project_jobs where id=(j.options->>'source')::uuid and stage='complete';
 if (meta->>'schema')::int not between 11 and (select max(version) from schema_history) or
    (meta->>'source')::uuid<>coalesce((src.options->>'foreign')::uuid,j.project_id) or
    (meta->>'full')::boolean<>(src.operation='backup') then raise exception 'unsupported package'; end if;
 target:=pg_temp.remap(meta->>'source');
 all_rows:=(meta->>'full')::boolean;
 if exists(select from parts where kind not in ('project','reference','sum','buckets') and
     v->>'project_id' is distinct from meta->>'source') or
   (not all_rows and exists(select from parts where kind in ('import_batches','observations'))) then
   raise exception 'mixed project'; end if;
 insert into projects(project_id,slug,name,revision,archived)
 values(target,case when j.operation='verify' then 'verify-'||target else j.options->>'slug' end,
   case when j.operation='verify' then 'Verification' else j.options->>'name' end,1,false);
 insert into memberships values(target,j.owner_id,'admin');
 if meta->>'format'='2' then
   update projects set preferences=jsonb_build_object(
     'zone',coalesce(meta->'preferences'->>'zone','UTC'),
     'description',coalesce(meta->'preferences'->>'description',''),
     'landing',case when all_rows then coalesce((
        select string_agg(pg_temp.remap(value)::text,'/' order by seq) from
        unnest(string_to_array(nullif(meta->'preferences'->>'landing',''),'/')) with ordinality t(value,seq)
     ),'') else '' end)
   where project_id=target;
 end if;

 insert into datasets(project_id,id,code,definition,revision,last_imported_at,last_changed_at)
 select target,pg_temp.remap(v->>'id'),v->>'code',pg_temp.rebind(v->'definition'),(v->>'revision')::bigint,
   case when all_rows then (v->>'last_imported_at')::timestamptz end,
   case when all_rows then (v->>'last_changed_at')::timestamptz end from parts where kind='datasets';
 insert into dataset_schemas
 select target,pg_temp.remap(v->>'dataset_id'),(v->>'version')::int,pg_temp.rebind(v->'definition')
 from parts where kind='dataset_schemas';
 insert into schema_fields
 select target,pg_temp.remap(v->>'dataset_id'),(v->>'version')::int,pg_temp.remap(v->>'field_id'),v->>'code'
 from parts where kind='schema_fields';
 insert into metrics
 select target,pg_temp.remap(v->>'id'),v->>'code',(v->>'version')::int from parts where kind='metrics';
 insert into metric_versions
 select target,pg_temp.remap(v->>'metric_id'),(v->>'version')::int,pg_temp.remap(v->>'dataset_id'),
   (v->>'schema_version')::int,pg_temp.remap(v->>'value_field'),pg_temp.rebind(v->'definition')
 from parts where kind='metric_versions';
 insert into dashboards
 select target,pg_temp.remap(v->>'id'),v->>'name',
   (case when all_rows then v->>'draft' else v->>'published' end)::bigint,
   case when all_rows then (v->>'published')::bigint end,
   (case when all_rows then v->>'revision' else v->>'published' end)::bigint
 from parts where kind='dashboards';
 insert into dashboard_revisions
 select target,pg_temp.remap(v->>'dashboard_id'),(v->>'revision')::bigint,
    pg_temp.rebind(case when all_rows then v->'definition' else v->'definition'||'{"PublishedAt":null}' end)
 from parts where kind='dashboard_revisions';
 insert into widget_metrics
 select target,pg_temp.remap(v->>'dashboard_id'),(v->>'revision')::bigint,pg_temp.remap(v->>'widget_id'),
    pg_temp.remap(v->>'metric_id'),(v->>'version')::int from parts where kind='widget_metrics';
 insert into import_batches
 select target,pg_temp.remap(v->>'dataset_id'),pg_temp.remap(v->>'batch_id'),
   'restored:'||(v->>'fingerprint'),pg_temp.rebind(v->'receipt'),(v->>'at')::timestamptz
 from parts where kind='import_batches';
 insert into observations
 select target,pg_temp.remap(v->>'dataset_id'),(v->>'schema_version')::int,(v->>'observed_at')::timestamptz,
   v->>'row_key',gen_random_uuid(),v->'payload',(v->>'revision')::bigint,pg_temp.remap(v->>'batch_id')
 from parts where kind='observations';
 update projects set last_imported_at=(select max(last_imported_at) from datasets where project_id=target)
   where project_id=target;
 if exists(
   with expected as (select pg_temp.remap(v->>'id') as dataset_id,(v->>'count')::bigint as n,
     (v->>'first')::timestamptz as lo,(v->>'last')::timestamptz as hi from parts where kind='reference'),
   actual as (select dataset_id,count(*) n,min(observed_at) lo,max(observed_at) hi
     from observations where project_id=target group by dataset_id)
   select from expected e full join actual a using(dataset_id)
   where row(e.n,e.lo,e.hi) is distinct from row(a.n,a.lo,a.hi)
 ) or exists(
   with expected as (select pg_temp.remap(v->>'id') dataset_id,v->>'key' as key,
     (v->>'sum')::numeric as total,(v->>'count')::bigint n from parts where kind='sum'),
   actual as (select dataset_id,f.key,sum((f.value->>'Text')::numeric) total,count(*) n
     from observations cross join lateral jsonb_each(payload) f
     where project_id=target and f.value->>'Kind'='number' group by dataset_id,f.key)
   select from expected e full join actual a using(dataset_id,key)
   where row(e.n,e.total) is distinct from row(a.n,a.total)
 ) then raise exception 'reference mismatch'; end if;
 if meta->>'format'='2' and all_rows and exists(
   with expected as (select pg_temp.remap(v->>'id') as id,v->'values_by_field' as values_by_field
     from parts where kind='buckets'),
   actual as (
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
where d.project_id=target group by d.id
   )
   select from expected e full join actual a using(id)
   where e.values_by_field is distinct from a.values_by_field
 ) then raise exception 'missing or empty field counts differ'; end if;
 insert into audit_entries(project_id,actor,action,resource,result,channel)
 values(target,j.owner_id::text,'restore.private',src.id::text,'ok','worker');
 perform set_config('harbor.target',target::text,true);
end $$;
set constraints all immediate;
