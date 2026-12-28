alter table projects add column preferences jsonb not null default '{}',
    add column settings_changed_at timestamptz;
create index widget_sources on widget_metrics(project_id,metric_id,version);
