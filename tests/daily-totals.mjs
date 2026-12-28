import assert from "node:assert/strict";

// Independent reference from raw observations, including days with no numeric measurements.
export function checkDays(sql){
  const differences=sql(`
    with raw as (
      select project_id,dataset_id,(observed_at at time zone 'UTC')::date as day,
             '' as field,count(*) as samples,0::numeric as amount
      from observations group by 1,2,3
      union all
      select project_id,dataset_id,(observed_at at time zone 'UTC')::date as day,
             key,count(*),sum((value->>'Text')::numeric)
      from observations cross join lateral jsonb_each(payload)
      where value->>'Kind'='number' group by 1,2,3,4
    )
    select count(*) from raw r full join observation_days d using(project_id,dataset_id,day,field)
    where (r.samples,r.amount) is distinct from (d.samples,d.amount);`);
  assert.equal(differences,"0","Daily counts and amounts must match raw observations");
}
