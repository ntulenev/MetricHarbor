create table quality_rules (
    project_id uuid, dataset_id uuid, definition jsonb not null, checked_at timestamptz not null,
    primary key(project_id,dataset_id),
    foreign key(project_id,dataset_id) references datasets
);
create index accepted_by_delivery on import_batches(project_id,dataset_id,at desc,batch_id)
    where receipt->>'Status'='accepted';
