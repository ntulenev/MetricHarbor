-- Only the isolated session sees incoming rows. A truncated stream cannot start promotion.
create temporary table transfer(doc jsonb not null);
copy transfer(doc) from stdin with (format csv,delimiter E'\x02',quote E'\x01');
