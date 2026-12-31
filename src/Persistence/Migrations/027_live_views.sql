create table live_views(
    project_id uuid not null, id uuid not null, owner_id uuid not null references users,
    dashboard_id uuid not null, page_id uuid not null, team boolean not null,
    is_default boolean not null, revision bigint not null, publication bigint not null,
    name text not null, selection jsonb not null, primary key(project_id,id),
    foreign key(project_id,dashboard_id) references dashboards,
    check(not (team and is_default)));
create unique index live_view_default on live_views(project_id,owner_id,dashboard_id,page_id)
    where is_default;
create index live_view_lookup on live_views(project_id,dashboard_id,team,owner_id);
create table dashboard_favorites(
    project_id uuid not null, owner_id uuid not null references users, dashboard_id uuid not null,
    primary key(project_id,owner_id,dashboard_id),
    foreign key(project_id,dashboard_id) references dashboards);
