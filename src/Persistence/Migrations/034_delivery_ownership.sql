-- Assignment survives a disabled fixed timer. Existing enabled timers remain unchanged.
create or replace view missed_deliveries as
select d.project_id,d.id dataset_id,d.code,e.owner_id,d.last_imported_at,e.hours
from datasets d join projects p using(project_id)
join delivery_expectations e on e.project_id=d.project_id and e.dataset_id=d.id
where e.hours is not null and not p.archived and not (d.definition->>'Archived')::boolean and
  (d.last_imported_at is null or d.last_imported_at+make_interval(hours=>e.hours)<now());

alter function daily_command(uuid,uuid,text,uuid,jsonb) rename to daily_command_033;
create function daily_command(p uuid,u uuid,a text,k uuid,b jsonb) returns jsonb language plpgsql as $$
declare
  d uuid; t uuid;
begin
  if a <> 'expect' or (b->>'hours')::int is distinct from 0 then
    return daily_command_033(p,u,a,k,b);
  end if;
  d := (b->>'dataset')::uuid;
  t := (b->>'owner')::uuid;
  if source_state(p,d) is null then raise exception 'not_found'; end if;
  if t is null then
    update delivery_expectations set hours=null where project_id=p and dataset_id=d;
  else
    if not exists(select from memberships join users on id=user_id where project_id=p and user_id=t
        and role in ('editor','admin') and not blocked) then raise exception 'invalid_request'; end if;
    insert into delivery_expectations(project_id,dataset_id,owner_id,hours) values(p,d,t,null)
      on conflict(project_id,dataset_id) do update set owner_id=t,hours=null;
  end if;
  return jsonb_build_object('id',d);
end $$;
