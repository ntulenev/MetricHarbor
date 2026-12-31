-- MetricHarbor local sample, PostgreSQL 17, schema 030.
-- Run with psql -X -v ON_ERROR_STOP=1 -f setup.sql after migrations.
-- Creates a portal administrator. Use only in a disposable local workspace.
-- The optional issuer override is for tests with an ephemeral loopback port.
begin;
set local search_path = pg_catalog, public;
set local time zone 'UTC';

do $demo$
declare
    demo_issuer constant text := coalesce(current_setting('metricharbor.demo_issuer', true), 'http://localhost:5090');
    engineering_id constant uuid := 'e8110000-0000-4000-8000-000000000001';
    store_id constant uuid := '570e0000-0000-4000-8000-000000000002';
    loaded_at constant timestamptz := date_trunc('second', now());
    utc_stamp constant text := to_char(loaded_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
    owner_id uuid;
    p record;
    dataset_id uuid;
    batch uuid;
    schema_doc jsonb;
    fields jsonb;
    metric record;
    volume_id uuid;
    average_id uuid;
    secondary_id uuid;
    board_id uuid;
    overview_id uuid;
    widgets jsonb;
    pages jsonb;
    design jsonb;
    snapshot jsonb;
begin
    -- Serialize with the migrator and keep other writers out during the empty-state check.
    perform pg_advisory_xact_lock(790432);
    if (select array_agg(version order by version) from schema_history) is distinct from array[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30] then
        raise exception 'Demo setup requires MetricHarbor schema 030';
    end if;
    if demo_issuer !~ '^http://(localhost|127[.]0[.]0[.]1):[0-9]+$' then
        raise exception 'Demo setup requires a loopback issuer';
    end if;
    lock table users, projects in share row exclusive mode;
    if (select count(*) from projects where project_id in (engineering_id, store_id)) = 2 then
        raise notice 'Demo already installed. No changes made.';
        return;
    end if;
    if exists (select from projects) or exists (
        select from users where issuer <> demo_issuer or subject not in ('owner', 'editor', 'reader', 'operator')
            or blocked or portal <> (subject = 'owner')
    ) then
        raise exception 'Use a fresh local workspace with no projects and only local sample accounts';
    end if;

    insert into users(id, issuer, subject, name, portal)
    select gen_random_uuid(), demo_issuer, account, account, account = 'owner'
    from unnest(array['owner','reader','editor']) account
    on conflict (issuer, subject) do nothing;
    select id into strict owner_id from users where issuer = demo_issuer and subject = 'owner';

    -- Mirror the two REST examples in build/seed.mjs. Fingerprints belong to the
    -- ordered, 42-row upsert batches and are checked against the REST imports.
    for p in select * from (values
        (engineering_id, 'engineering', 'Engineering', 'releases', 'Releases',
         'team', 'service', 'p75', 'Delivery overview', 'Services', 'Service performance',
         'BD43A8422B73849D5BCA320B59ABECC03B6CC2BCE40B3D03AE59BB9F28D088AF'),
        (store_id, 'online-store', 'Online Store', 'orders', 'Orders',
         'store', 'region', 'revenue', 'Sales overview', 'Regions', 'Regional sales',
         'BAC39A9B9A7EFAB60B02DD133FE93DC6FBD324FBF70BD05EF576DCA54EA4BB0B')
    ) as sample(pid, slug, name, unit, label, dimension, detail, measure, board, tab, heading, fingerprint)
    loop
        insert into projects(project_id, slug, name, archived, revision, last_imported_at)
        values (p.pid, p.slug, p.name, false, 3, loaded_at);
        insert into memberships(project_id, user_id, role)
        select p.pid, id, case when subject = 'owner' or (subject = 'editor' and p.pid = engineering_id)
            then 'admin' else 'viewer' end
        from users where issuer = demo_issuer and subject in ('owner','editor','reader');

        -- Dataset and immutable first schema. The two text fields form the key with time.
        dataset_id := gen_random_uuid();
        batch := gen_random_uuid();
        select jsonb_agg(jsonb_build_object(
            'Id', jsonb_build_object('Value', gen_random_uuid()), 'Key', jsonb_build_object('Value', code),
            'Name', initcap(code), 'Type', case when pos <= 2 then 'text' else 'number' end,
            'KeyPart', pos <= 2, 'Required', true, 'Prepared', code = 'p75', 'Allowed', '[]'::jsonb
        ) order by pos) into fields
        from unnest(array[p.dimension, p.detail, 'count', p.measure]) with ordinality f(code, pos);
        schema_doc := jsonb_build_object(
            'ProjectId', jsonb_build_object('Value', p.pid), 'Id', jsonb_build_object('Value', dataset_id),
            'Key', jsonb_build_object('Value', p.unit), 'Name', p.label, 'Fields', fields,
            'Grain', 'instant', 'TimeZone', 'UTC', 'Version', 1, 'Revision', 1, 'Archived', false);
        insert into datasets(project_id, id, code, definition, revision, last_imported_at)
        values (p.pid, dataset_id, p.unit, schema_doc, 1, loaded_at);
        insert into dataset_schemas(project_id, dataset_id, version, definition)
        values (p.pid, dataset_id, 1, schema_doc);
        insert into schema_fields(project_id, dataset_id, version, field_id, code)
        select p.pid, dataset_id, 1, (f #>> '{Id,Value}')::uuid, f #>> '{Key,Value}' from jsonb_array_elements(fields) f;

        insert into import_batches(project_id, dataset_id, batch_id, fingerprint, receipt, at)
        values (p.pid, dataset_id, batch, p.fingerprint, jsonb_build_object(
            'BatchId', jsonb_build_object('Value', batch), 'At', utc_stamp, 'Actor', owner_id, 'Channel', 'sql',
            'Status', 'accepted', 'Inserted', 42, 'Updated', 0, 'Rejected', 0,
            'Start', '2028-02-16T08:00:00Z', 'End', '2028-02-29T19:00:00Z'), loaded_at);

        with samples as (
            select i, j, hr, case when p.pid = engineering_id then team else store end as category,
                case when p.pid = engineering_id then service else region end as item,
                case when p.pid = engineering_id then 1 + (i*3 + j*2) % 7
                    when i = 13 then final_orders else 3 + (i*7 + j*3) % 11 end as qty
            from generate_series(0,13) i cross join (values
                (0, 8, 'Platform', 'Gateway', 'north', 'Coast',   12),
                (1,18, 'Platform', 'Search',  'north', 'Central',  8),
                (2,19, 'Product',  'Catalog', 'south', 'Hills',    5)
            ) as slots(j, hr, team, service, store, region, final_orders)
        )
        insert into observations(project_id, dataset_id, schema_version, observed_at, row_key, id, payload, revision, batch_id)
        select p.pid, dataset_id, 1, date '2028-02-16' + i + make_interval(hours => hr),
            format('4:text%s:%s4:text%s:%s', length(category), category, length(item), item), gen_random_uuid(),
            jsonb_build_object(
                p.dimension, jsonb_build_object('Kind', 'text', 'Text', category),
                p.detail, jsonb_build_object('Kind', 'text', 'Text', item),
                'count', jsonb_build_object('Kind', 'number', 'Text', qty::text),
                p.measure, jsonb_build_object('Kind', 'number', 'Text',
                    (case when p.pid = engineering_id then 4 + (i + 2*j) % 5 else qty * (32 + 5*j) end)::text)
            ), 1, batch
        from samples;

        -- Versioned metrics pin the dataset schema and the actual value field.
        volume_id := gen_random_uuid();
        secondary_id := gen_random_uuid();
        average_id := gen_random_uuid();
        for metric in select * from (values
            (volume_id, 'volume', p.label, 'count', 'sum', p.unit, 0),
            (average_id, 'average', 'Average volume', 'count', 'avg', p.unit, 1),
            (secondary_id, case when p.pid = engineering_id then 'latency' else 'sales' end,
             case when p.pid = engineering_id then 'Lead time P75' else 'Revenue' end, p.measure,
             case when p.pid = engineering_id then 'prepared' else 'sum' end,
             case when p.pid = engineering_id then 'hours' else 'credits' end,
             case when p.pid = engineering_id then 1 else 2 end)
        ) as spec(mid, code, name, field, calculation, unit, decimals)
        loop
            insert into metrics(project_id, id, code, version) values (p.pid, metric.mid, metric.code, 1);
            insert into metric_versions(project_id, metric_id, version, dataset_id, schema_version, value_field, definition)
            select p.pid, metric.mid, 1, dataset_id, 1, (f #>> '{Id,Value}')::uuid, jsonb_build_object(
                'Id', jsonb_build_object('Value', metric.mid), 'Key', jsonb_build_object('Value', metric.code),
                'Name', metric.name, 'Owner', 'editor', 'Description', 'Synthetic daily observations',
                'Schema', schema_doc, 'ValueField', f->'Key', 'Aggregation', metric.calculation,
                'Unit', metric.unit, 'Precision', metric.decimals, 'Version', 1,
                'Dimensions', jsonb_build_array(fields->0->'Key', fields->1->'Key'))
            from jsonb_array_elements(fields) f where f #>> '{Key,Value}' = metric.field;
        end loop;

        -- The overview has five widgets. The second page has a chart and a table.
        board_id := gen_random_uuid();
        overview_id := gen_random_uuid();
        select jsonb_agg(jsonb_build_object(
            'Id', jsonb_build_object('Value', gen_random_uuid()), 'Title', title, 'Type', kind,
            'MetricId', jsonb_build_object('Value', mid), 'MetricVersion', 1,
            'Layout', jsonb_build_object('X', x, 'Y', y, 'Width', w, 'Height', h),
            'Interval', bucket,
            'GroupBy', case when dimension is not null then jsonb_build_object('Value', dimension) end,
            'FilterField', case when linked then fields->0->'Id' end
        ) order by pos) into widgets
        from (values
            (1, p.label || ' delivered', volume_id, 'kpi', 0,0,4,3, 'total', null, true),
            (2, 'Average per observation', average_id, 'kpi', 4,0,4,3, 'total', null, true),
            (3, case when p.pid = engineering_id then 'All teams' else 'Revenue' end,
             case when p.pid = engineering_id then volume_id else secondary_id end,
             'kpi', 8,0,4,3, 'total', null, p.pid = store_id),
            (4, 'Daily ' || p.unit, volume_id, 'line', 0,3,7,6, 'day', p.dimension, true),
            (5, p.label || ' by ' || p.dimension, volume_id, 'bar', 7,3,5,6, 'total', p.dimension, false),
            (6, case when p.pid = engineering_id then 'Lead time by service' else 'Revenue by region' end,
             secondary_id, case when p.pid = engineering_id then 'line' else 'bar' end,
             0,0,7,6, case when p.pid = engineering_id then 'day' else 'total' end, p.detail, true),
            (7, p.label || ' by ' || p.detail, volume_id, 'table', 7,0,5,6, 'total', p.detail, true)
        ) as layout(pos, title, mid, kind, x,y,w,h, bucket, dimension, linked);

        select jsonb_agg(jsonb_build_object(
            'Id', jsonb_build_object('Value', page_id), 'Name', tab,
            'Sections', jsonb_build_array(jsonb_build_object(
                'Id', jsonb_build_object('Value', gen_random_uuid()), 'Name', heading, 'Widgets', items))
        ) order by pos) into pages
        from (values
            (1, overview_id, 'Overview', 'Performance', jsonb_path_query_array(widgets, '$[0 to 4]')),
            (2, gen_random_uuid(), p.tab, p.heading, jsonb_path_query_array(widgets, '$[5 to 6]'))
        ) as tabs(pos, page_id, tab, heading, items);

        -- Match the editor's empty draft, saved layout and first publication.
        design := jsonb_build_object('Name', p.board, 'Pages', pages, 'Start', jsonb_build_object('Value', overview_id),
            'From', '2028-02-16', 'To', '2028-03-01');
        snapshot := jsonb_build_object('Id', jsonb_build_object('Value', board_id),
            'ProjectId', jsonb_build_object('Value', p.pid));
        insert into dashboards(project_id, id, name, draft, published, revision)
        values (p.pid, board_id, p.board, 3, 3, 3);
        insert into dashboard_revisions(project_id, dashboard_id, revision, definition)
        select p.pid, board_id, rev, snapshot || jsonb_build_object(
            'Revision', rev, 'PublishedAt', case when rev = 3 then utc_stamp end,
            'Design', case when rev = 1 then jsonb_build_object('Name', p.board, 'Pages', '[]'::jsonb) else design end)
        from generate_series(1,3) rev;
        insert into widget_metrics(project_id, dashboard_id, revision, widget_id, metric_id, version)
        select p.pid, board_id, rev, (widget #>> '{Id,Value}')::uuid, (widget #>> '{MetricId,Value}')::uuid, 1
        from generate_series(2,3) rev cross join jsonb_array_elements(widgets) widget;

        insert into audit_entries(project_id, actor, action, resource, result, channel)
        values (p.pid, owner_id, 'demo.setup', p.slug, 'ok', 'sql'),
               (p.pid, owner_id, 'import', dataset_id, 'accepted', 'sql'),
               (p.pid, owner_id, 'dashboard.publish', board_id, 'ok', 'sql');
    end loop;
end
$demo$;

commit;
