create table review_schedules (
    project_id uuid references projects, view_id uuid not null, owner_id uuid references users,
    revision bigint not null, definition jsonb not null, due_at timestamptz,
    primary key(project_id,view_id)
);
create index review_due on review_schedules(due_at) where due_at is not null;
create table review_runs (
    project_id uuid not null, view_id uuid not null, frequency text not null,
    cutoff date not null, edition_id uuid not null,
    primary key(project_id, view_id, frequency, cutoff),
    foreign key (project_id,view_id) references review_schedules
);
create table review_preferences (
    project_id uuid references projects, user_id uuid references users,
    since_at timestamptz not null, primary key(project_id,user_id)
);
