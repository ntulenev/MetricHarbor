-- Exact UTC buckets for unfiltered day-or-longer sums and row counts. The empty
-- field records every observation, including days with no numeric measurements.
-- A statement trigger reduces each batch before updating a bucket. Transition
-- tables also cover bulk restoration, migration, correction and conflict updates.
lock table observations in share row exclusive mode;
create table observation_days(
    project_id uuid,
    dataset_id uuid,
    field text collate "C",
    day date,
    samples bigint not null,
    amount numeric not null,
    primary key(project_id,dataset_id,day,field),
    foreign key(project_id,dataset_id) references datasets on delete cascade
);

create function observation_values(payload jsonb)
returns table(field text, amount numeric)
language sql immutable parallel safe as $$
    select ''::text,0::numeric
    union all
    select key,(value->>'Text')::numeric from jsonb_each(payload)
    where value->>'Kind'='number'
$$;

insert into observation_days
select project_id,dataset_id,v.field,(observed_at at time zone 'UTC')::date,count(*),sum(v.amount)
from observations cross join lateral observation_values(payload) v
group by 1,2,3,4;

create function adjust_observation_days() returns trigger language plpgsql as $$
declare direction int := tg_argv[0]::int;
begin
    insert into observation_days as d
    select project_id,dataset_id,v.field,(observed_at at time zone 'UTC')::date,
           direction*count(*),direction*sum(v.amount)
    from changed_rows cross join lateral observation_values(payload) v
    group by 1,2,3,4 order by 1,2,3,4
    on conflict(project_id,dataset_id,field,day) do update
        set samples=d.samples+excluded.samples,amount=d.amount+excluded.amount;

    if direction<0 then
        delete from observation_days d using (
            select distinct project_id,dataset_id,(observed_at at time zone 'UTC')::date as day
            from changed_rows
        ) x where d.samples=0 and d.project_id=x.project_id and d.dataset_id=x.dataset_id and d.day=x.day;
    end if;
    return null;
end
$$;

create trigger days_insert after insert on observations
    referencing new table as changed_rows for each statement execute function adjust_observation_days('1');
create trigger days_delete after delete on observations
    referencing old table as changed_rows for each statement execute function adjust_observation_days('-1');
create trigger days_update_before_image after update on observations
    referencing old table as changed_rows for each statement execute function adjust_observation_days('-1');
create trigger days_update_after_image after update on observations
    referencing new table as changed_rows for each statement execute function adjust_observation_days('1');

create function clear_observation_days() returns trigger language plpgsql as $$
begin
    truncate observation_days;
    return null;
end
$$;
create trigger days_truncate after truncate on observations
    for each statement execute function clear_observation_days();
