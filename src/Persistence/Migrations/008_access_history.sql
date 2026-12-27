create table installation_audit (
    id bigint generated always as identity primary key,
    at timestamptz not null default now(),
    actor uuid not null references users,
    action text not null,
    target uuid not null references users,
    channel text not null
);
do $$ begin
    if exists(select from pg_roles where rolname='portal') then
        revoke update, delete, truncate on installation_audit from portal;
    end if;
end $$;

alter table datasets add column last_changed_at timestamptz;
update datasets set last_changed_at=last_imported_at;
