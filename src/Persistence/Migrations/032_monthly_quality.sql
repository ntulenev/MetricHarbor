create or replace function queue_quality_periods() returns trigger language plpgsql as $$
begin
    if not exists(select from quality_rules where next_due is not null) then return null; end if;
    insert into quality_pending(project_id,dataset_id,period)
    select distinct c.project_id,c.dataset_id,w.period
    from changed_rows c join quality_rules r using(project_id,dataset_id)
    join datasets d on d.project_id=c.project_id and d.id=c.dataset_id
    cross join lateral (select date_trunc(
        case r.definition#>>'{Rule,Period}' when 'weekly' then 'week' when 'monthly' then 'month' else 'day' end,
        c.observed_at at time zone (d.definition->>'TimeZone'))::date period) w
    where r.next_due is not null and w.period between r.first_period and
        (r.definition#>>'{Latest,Window,Start}')::date
    on conflict do nothing;
    return null;
end
$$;
