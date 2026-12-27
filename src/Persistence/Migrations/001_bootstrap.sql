create table installation(singleton boolean primary key default true check(singleton),
    created_at timestamptz not null default now());
insert into installation default values;
