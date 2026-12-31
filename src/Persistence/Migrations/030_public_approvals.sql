-- A project-wide address cannot express consent to individual publication revisions.
with retired as (
    update projects set anonymous_viewer=false, public_address=null, revision=revision+1
    where anonymous_viewer returning project_id
)
insert into audit_entries(project_id,actor,action,resource,result,channel)
select project_id,'migration','viewer.disable',project_id::text,'ok','operations' from retired;

create table public_approvals(
    project_id uuid not null,
    dashboard_id uuid not null,
    revision bigint not null,
    approved_by uuid not null references users(id),
    approved_at timestamptz not null default now(),
    primary key(project_id,dashboard_id),
    foreign key(project_id,dashboard_id,revision) references dashboard_revisions
);
