-- Offline, database owner only. Supply current_owner and next_owner as local account UUIDs.
\set ON_ERROR_STOP on
begin;
select pg_advisory_xact_lock(790433);
lock table users in share row exclusive mode;
select exists (select from users where portal and id=:'current_owner'::uuid)
    and exists (select from users where not blocked and not portal and id=:'next_owner'::uuid)
    as valid_transfer \gset
\if :valid_transfer
update users set portal=false, revision=revision+1 where id=:'current_owner'::uuid;
update users set portal=true, revision=revision+1 where id=:'next_owner'::uuid;
insert into installation_audit(actor, action, target, channel)
values (:'current_owner'::uuid, 'owner.transfer', :'next_owner'::uuid, 'offline');
commit;
\else
rollback;
\echo 'Expected the current owner and a distinct active replacement.'
select 1/0;
\endif
