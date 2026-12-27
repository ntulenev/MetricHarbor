create role portal login;
alter default privileges grant select,insert,update,delete on tables to portal;
alter default privileges grant usage,select on sequences to portal;
