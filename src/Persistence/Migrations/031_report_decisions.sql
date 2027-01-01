-- Revisions have the same retention boundary as their exact report edition.
create table report_decisions (
    project_id uuid not null,
    id uuid not null,
    revision bigint not null check (revision > 0),
    edition_id uuid not null,
    owner_id uuid,
    due date,
    closed boolean not null,
    updated_at timestamptz not null,
    definition jsonb not null,
    primary key (project_id, id, revision),
    foreign key (project_id, edition_id) references report_editions(project_id, id) on delete cascade,
    check ((owner_id is null) = (due is null))
);
create index decision_source on report_decisions(project_id, edition_id);
create index decision_inbox on report_decisions(project_id, closed, due, owner_id);