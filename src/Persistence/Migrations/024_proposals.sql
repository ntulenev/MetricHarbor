alter table integration_grants drop constraint integration_grants_profile_check;
alter table integration_grants add constraint integration_grants_profile_check
    check(profile in ('viewer','writer','monitor','author'));

create table dashboard_proposals(
    project_id uuid references projects, id uuid, grant_id uuid not null,
    submitted_at timestamptz not null, definition jsonb not null, dashboard_id uuid,
    primary key(project_id,id), unique(project_id,dashboard_id),
    foreign key(project_id,grant_id) references integration_grants,
    foreign key(project_id,dashboard_id) references dashboards);
create table proposal_publications(
    project_id uuid, dashboard_id uuid, revision bigint,
    publisher uuid not null references users, published_at timestamptz not null,
    primary key(project_id,dashboard_id,revision),
    foreign key(project_id,dashboard_id) references dashboard_proposals(project_id,dashboard_id),
    foreign key(project_id,dashboard_id,revision) references dashboard_revisions);
create index proposal_inbox on dashboard_proposals(project_id,submitted_at desc,id);
