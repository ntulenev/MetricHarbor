create table grant_datasets(project_id uuid,grant_id uuid,dataset_id uuid,primary key(project_id,grant_id,dataset_id),
 foreign key(project_id,grant_id) references integration_grants,foreign key(project_id,dataset_id) references datasets);
