create table metrics(project_id uuid references projects,id uuid,code text not null,version int not null,primary key(project_id,id),unique(project_id,code));
create table metric_versions(project_id uuid,metric_id uuid,version int,dataset_id uuid,schema_version int,value_field uuid,
 definition jsonb not null,primary key(project_id,metric_id,version),foreign key(project_id,metric_id) references metrics,
 foreign key(project_id,dataset_id,schema_version) references dataset_schemas,
 foreign key(project_id,dataset_id,schema_version,value_field) references schema_fields);
create table dashboards(project_id uuid references projects,id uuid,name text not null,draft bigint not null,published bigint,revision bigint not null,
 primary key(project_id,id));
create table dashboard_revisions(project_id uuid,dashboard_id uuid,revision bigint,definition jsonb not null,
 primary key(project_id,dashboard_id,revision),foreign key(project_id,dashboard_id) references dashboards);
create table widget_metrics(project_id uuid,dashboard_id uuid,revision bigint,widget_id uuid,metric_id uuid,version int,
 primary key(project_id,dashboard_id,revision,widget_id),foreign key(project_id,dashboard_id,revision) references dashboard_revisions,
 foreign key(project_id,metric_id,version) references metric_versions);
