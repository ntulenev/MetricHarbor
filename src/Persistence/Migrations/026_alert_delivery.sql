create index alert_digest on alert_events(project_id,id)
    where kind in ('raised','recovered','resolve','retired');
create table alert_subscriptions(
    project_id uuid references projects, alias text, preference jsonb not null, revision bigint not null,
    position bigint not null, leased_until timestamptz, last_sent timestamptz,
    primary key(project_id,alias));
