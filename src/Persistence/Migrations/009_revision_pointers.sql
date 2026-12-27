-- New revisions are inserted after moving the pointer, within the same transaction.
alter table dashboards
    add constraint draft_revision_exists foreign key(project_id,id,draft)
        references dashboard_revisions(project_id,dashboard_id,revision) deferrable initially deferred,
    add constraint published_revision_exists foreign key(project_id,id,published)
        references dashboard_revisions(project_id,dashboard_id,revision) deferrable initially deferred;
alter table metrics add constraint latest_metric_exists foreign key(project_id,id,version)
    references metric_versions(project_id,metric_id,version) deferrable initially deferred;
