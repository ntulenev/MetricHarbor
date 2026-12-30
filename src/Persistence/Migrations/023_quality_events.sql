alter table integration_grants drop constraint integration_grants_profile_check;
alter table integration_grants add constraint integration_grants_profile_check
    check(profile in ('viewer','writer','monitor'));
create index quality_feed on quality_events(project_id,sequence)
    where kind in ('opened','updated','resolved','reopened','retired');
