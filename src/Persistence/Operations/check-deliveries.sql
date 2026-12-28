-- Execute with psql -X -v ON_ERROR_STOP=1 from the installation monitor.
select project_id,dataset_id,owner_id,last_imported_at,hours from missed_deliveries;
do $$ begin
  if exists(select from missed_deliveries) then raise exception 'Overdue deliveries'; end if;
end $$;
