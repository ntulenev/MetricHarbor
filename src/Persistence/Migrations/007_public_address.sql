alter table projects add column public_address uuid unique;
update projects set public_address=project_id where anonymous_viewer;
alter table projects add constraint public_visibility check (anonymous_viewer = (public_address is not null));
