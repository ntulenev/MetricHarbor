create table datasets(project_id uuid references projects,id uuid,code text not null,definition jsonb not null,
 revision bigint not null,last_imported_at timestamptz,primary key(project_id,id),unique(project_id,code));
create table dataset_schemas(project_id uuid,dataset_id uuid,version int,definition jsonb not null,
 primary key(project_id,dataset_id,version),foreign key(project_id,dataset_id) references datasets);
create table schema_fields(project_id uuid,dataset_id uuid,version int,field_id uuid,code text not null,
 primary key(project_id,dataset_id,version,field_id),unique(project_id,dataset_id,version,code),
 foreign key(project_id,dataset_id,version) references dataset_schemas);
create table import_batches(project_id uuid,dataset_id uuid,batch_id uuid,fingerprint text not null,receipt jsonb not null,
 at timestamptz not null default now(), primary key(project_id,dataset_id,batch_id),
 foreign key(project_id,dataset_id) references datasets);
create table observations(project_id uuid,dataset_id uuid,schema_version int not null,observed_at timestamptz not null,
 row_key text collate "C" not null,id uuid not null,payload jsonb not null,revision bigint not null,batch_id uuid,
 primary key(project_id,dataset_id,observed_at,row_key),unique(project_id,dataset_id,id),
 foreign key(project_id,dataset_id,schema_version) references dataset_schemas,
 foreign key(project_id,dataset_id,batch_id) references import_batches deferrable initially deferred);
