create table alert_watches(
    project_id uuid, metric_id uuid, version int, definition jsonb not null, next_due timestamptz,
    primary key(project_id,metric_id,version),
    foreign key(project_id,metric_id,version) references metric_versions);
create index alert_due on alert_watches(next_due) where next_due is not null;
create table alert_events(
    id bigint generated always as identity primary key, project_id uuid, metric_id uuid, version int,
    kind text not null, recorded_at timestamptz not null, definition jsonb not null,
    foreign key(project_id,metric_id,version) references alert_watches);
create index alert_history on alert_events(project_id,metric_id,version,id desc);
