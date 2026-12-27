-- Run only against the isolated restoration, before granting it network access.
-- psql -v restored_database=... -f quarantine.sql
\set ON_ERROR_STOP on
begin;
select current_database() = :'restored_database' and current_database() <> 'postgres' as isolated \gset
\if :isolated
with retired as (
    update projects set anonymous_viewer=false, public_address=null, revision=revision+1
    where anonymous_viewer returning project_id
)
insert into audit_entries(project_id,actor,action,resource,result,channel)
select project_id,'recovery','viewer.disable',project_id::text,'ok','operations' from retired;

with retired as (
    update integration_grants set revoked=true,revision=revision+1
    where not revoked returning project_id,id
)
insert into audit_entries(project_id,actor,action,resource,result,channel)
select project_id,'recovery','grant.revoke',id::text,'ok','operations' from retired;
\else
rollback;
\echo 'Refusing to modify a database that does not match the restoration target'
select 1/0;
\endif
commit;
