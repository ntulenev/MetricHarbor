create table users(
 id uuid primary key,issuer text not null,subject text not null,name text not null,
 portal boolean not null default false,blocked boolean not null default false,revision bigint not null default 1,
 unique(issuer,subject));
create unique index bootstrap_admin on users(portal) where portal;
create table projects(project_id uuid primary key,slug text not null unique,name text not null,
 archived boolean not null,revision bigint not null,last_imported_at timestamptz);
create table memberships(project_id uuid references projects,user_id uuid references users,role text not null,
 primary key(project_id,user_id),check(role in ('admin','editor','viewer')));
create table audit_entries(project_id uuid references projects,id bigint generated always as identity,
 at timestamptz not null default now(),actor text not null,action text not null,resource text not null,
 result text not null,channel text not null,primary key(project_id,id));
create table integration_grants(project_id uuid references projects,id uuid not null,subject text not null,
 profile text not null check(profile in ('viewer','writer')),expires timestamptz not null,revoked boolean not null default false,
 author uuid not null references users,last_used timestamptz,revision bigint not null default 1,primary key(project_id,id));
create unique index active_subject on integration_grants(subject) where not revoked;
do $$ begin
 if exists(select from pg_roles where rolname='portal') then
 revoke update,delete on audit_entries from portal;
 revoke insert,update,delete on schema_history,installation from portal;
 end if;
end $$;
