alter table projects add column anonymous_viewer boolean not null default false,
    add constraint anonymous_viewer_requires_active_project check (not archived or not anonymous_viewer);
