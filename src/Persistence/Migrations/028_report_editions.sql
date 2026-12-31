create table report_editions(
    project_id uuid not null, id uuid not null, dashboard_id uuid not null, page_id uuid not null,
    publication bigint not null, title text not null, revision bigint not null,
    status text not null check (status in ('draft','published','withdrawn')),
    captured_at timestamptz not null, expires_at timestamptz not null, published_at timestamptz,
    incomplete boolean not null, previous_id uuid, definition jsonb not null,
    primary key(project_id,id),
    foreign key(project_id,dashboard_id,publication) references dashboard_revisions);
create index report_page on report_editions(project_id,dashboard_id,page_id,captured_at desc);
create index report_retention on report_editions(project_id,expires_at);
