-- Run only against the isolated restoration, before granting it network access.
-- psql -v restored_database=... -f quarantine.sql
\set ON_ERROR_STOP on
begin;
select current_database() = :'restored_database' and current_database() <> 'postgres' as isolated \gset
\if :isolated
select min(version)=1 and count(*)=max(version) and max(version) between 5 and 30 as supported,
       max(version)>=30 as has_approvals,
       max(version)>=29 as has_reviews,
       max(version)>=28 as has_editions,
       max(version)>=26 as has_subscriptions,
       max(version)>=11 as has_jobs, max(version)>=7 as has_address, max(version)=6 as has_sharing
from schema_history \gset
\if :supported
\if :has_editions
with held as (
    update report_editions set status='draft',revision=revision+1,published_at=null,
        definition=definition || jsonb_build_object('Status','draft','Revision',revision+1,
            'PublishedAt',null,'Reason',null)
    where status='published' returning project_id,id
)
insert into audit_entries(project_id,actor,action,resource,result,channel)
select project_id,'recovery','report.quarantine',id::text,'ok','operations' from held;
\endif
\if :has_reviews
delete from review_preferences;
update review_schedules set due_at=null, revision=revision+1,
    definition=jsonb_set(jsonb_set(jsonb_set(definition,'{Cadence,Enabled}','false'),
        '{Status}','"paused"'),'{Revision}',to_jsonb(revision+1));
\endif
\if :has_approvals
delete from public_approvals;
\endif
\if :has_subscriptions
delete from alert_subscriptions;
\endif
\if :has_jobs
delete from backup_schedules;
delete from backup_operators;
update project_jobs set stage='cancelled',lease=null,deadline=null,updated_at=now()
where stage in ('queued','working','staging','paused','ready','staged','compared','live');
\endif
\if :has_address
with retired as (
    update projects set anonymous_viewer=false, public_address=null, revision=revision+1
    where anonymous_viewer returning project_id
)
insert into audit_entries(project_id,actor,action,resource,result,channel)
select project_id,'recovery','viewer.disable',project_id::text,'ok','operations' from retired;
\elif :has_sharing
with retired as (
    update projects set anonymous_viewer=false, revision=revision+1
    where anonymous_viewer returning project_id
)
insert into audit_entries(project_id,actor,action,resource,result,channel)
select project_id,'recovery','viewer.disable',project_id::text,'ok','operations' from retired;
\endif

with retired as (
    update integration_grants set revoked=true,revision=revision+1
    where not revoked returning project_id,id
)
insert into audit_entries(project_id,actor,action,resource,result,channel)
select project_id,'recovery','grant.revoke',id::text,'ok','operations' from retired;
\else
rollback;
\echo 'Refusing to quarantine an unsupported or incomplete ledger'
select 1/0;
\endif
\else
rollback;
\echo 'Refusing to modify a database that does not match the restoration target'
select 1/0;
\endif
commit;
