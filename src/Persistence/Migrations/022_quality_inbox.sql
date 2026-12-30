alter table quality_rules add column first_period date, add column next_due timestamptz;
update quality_rules set first_period=(definition#>>'{Latest,Window,Start}')::date,
    next_due=now() where definition#>>'{Rule,Period}'<>'off';

create table quality_issues (
    project_id uuid, dataset_id uuid, id uuid, rule_revision bigint not null, period date not null,
    state text not null check(state in ('open','acknowledged','resolved','retired')),
    updated_at timestamptz not null, definition jsonb not null,
    primary key(project_id,id), unique(project_id,dataset_id,rule_revision,period),
    foreign key(project_id,dataset_id) references quality_rules
);
create index quality_inbox on quality_issues(project_id,updated_at desc,id);
create table quality_events (
    sequence bigint generated always as identity primary key,
    project_id uuid not null, dataset_id uuid not null, issue_id uuid not null, revision bigint not null,
    period date not null, kind text not null, at timestamptz not null, finding text not null,
    actor uuid references users, assignee uuid references users, note text,
    unique(project_id,issue_id,revision),
    foreign key(project_id,issue_id) references quality_issues,
    foreign key(project_id,dataset_id) references datasets
);

-- Queue only changed, previously checked slices. Future windows are checked at their deadline.
create table quality_pending (
    project_id uuid, dataset_id uuid, period date,
    primary key(project_id,dataset_id,period),
    foreign key(project_id,dataset_id) references quality_rules
);
create function queue_quality_periods() returns trigger language plpgsql as $$
begin
    if not exists(select from quality_rules where next_due is not null) then return null; end if;
    insert into quality_pending(project_id,dataset_id,period)
    select distinct c.project_id,c.dataset_id,w.period
    from changed_rows c join quality_rules r using(project_id,dataset_id)
    join datasets d on d.project_id=c.project_id and d.id=c.dataset_id
    cross join lateral (select date_trunc(
        case r.definition#>>'{Rule,Period}' when 'weekly' then 'week' else 'day' end,
        c.observed_at at time zone (d.definition->>'TimeZone'))::date period) w
    where r.next_due is not null and w.period between r.first_period and
        (r.definition#>>'{Latest,Window,Start}')::date
    on conflict do nothing;
    return null;
end
$$;
create trigger quality_insert after insert on observations
    referencing new table as changed_rows for each statement execute function queue_quality_periods();
create trigger quality_delete after delete on observations
    referencing old table as changed_rows for each statement execute function queue_quality_periods();
create trigger quality_update_old after update on observations
    referencing old table as changed_rows for each statement execute function queue_quality_periods();
create trigger quality_update_new after update on observations
    referencing new table as changed_rows for each statement execute function queue_quality_periods();
