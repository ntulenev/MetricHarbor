import {readFileSync} from "node:fs";
// Twenty sites, twelve regions and seven plots. A three-year selection exceeds one page response.
const seed=readFileSync('src/Persistence/Demo/setup.sql','utf8').replaceAll('\r','')
.replace(/with samples as \([\s\S]*?insert into observations/, "with samples as (select i, j, 8 hr, 'site-'||lpad(j::text,2,'0') category, 'region-'||(j%12)::text item, j+(i%5) qty from generate_series(0,1095) i cross join generate_series(1,20) j) insert into observations")
.replace("date '2028-02-16' + i","date '2026-01-01' + i")
.replace(/\(1, p.label \|\| ' delivered'[\s\S]*?\) as layout/, `(1,'Orders',volume_id,'kpi',0,0,6,3,'total',null,true),
(2,'Orders by site',volume_id,'line',0,3,6,6,'day',p.dimension,true),
(3,'Average by site',average_id,'bar',6,3,6,6,'day',p.dimension,true),
(4,'Revenue by site',secondary_id,'line',0,9,6,6,'day',p.dimension,true),
(5,'Orders by region',volume_id,'line',6,9,6,6,'day',p.detail,true),
(6,'Average by region',average_id,'bar',0,15,6,6,'day',p.detail,true),
(7,'Revenue by region',secondary_id,'line',6,15,6,6,'day',p.detail,true),
(8,'Daily orders',volume_id,'line',0,21,6,6,'day',null,true)) as layout`)
.replace("'$[0 to 4]'","'$[0 to 7]'").replace(/\),\n +\(2, gen_random_uuid\(\), p.tab.*?\n/,")\n")
.replace("'From', '2028-02-16', 'To', '2028-03-01'","'From', '2026-01-01', 'To', '2026-04-01'");

export function chartSeed(kind){
  if(kind==="grouped")return seed;
  if(kind==="ordinary")return seed.replaceAll(/'day',p\.(dimension|detail)/g,"'day',null");
  if(kind==="categories")return seed.replaceAll("'day',","'total',").replace("'total',null,true)) as layout","'total',p.dimension,true)) as layout");
  throw Error("Unknown profile");
}
