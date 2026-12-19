/**
 * Generates supabase/starter_catalog.sql: starter vehicle listings and bank partners for
 * the live database, so the website isn't empty on day one. These are SAMPLE listings —
 * replace or remove them from Owner → Vehicles before launch. Bank contact details are
 * left blank for the owner to fill in.
 *
 *   npm run db:starter:generate
 */
import { writeFileSync } from 'node:fs';
import { VEHICLES } from '../src/data/catalog';
import { BANKS } from '../src/data/seed';

const q = (v: unknown): string => {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (Array.isArray(v)) return `array[${v.map(q).join(',')}]::text[]`;
  if (typeof v === 'object') return `${q(JSON.stringify(v))}::jsonb`;
  return `'${String(v).replace(/'/g, "''")}'`;
};

const banks = BANKS.map((b) => `(${[q(b.name), q(b.short), q(b.branch), q('To be updated'), q(''), q(b.color), q(b.rate), q(b.products)].join(',')})`);
const vehicles = VEHICLES.map((v, i) => `(${[q(v.id.toUpperCase()), q(v.brand), q(v.model), q(v.category), q(v.condition), v.year, v.price, q(v.location), q(v.fuel), q(v.power), q(v.transmission), q(v.usage), v.owners, q(v.color), q(v.specs), q(v.description), v.featured, v.financeAvailable, q(v.status), `now() - interval '${i} hours'`].join(',')})`);

const sql = `-- Starter catalogue for the live database (sample listings — edit in Owner → Vehicles).
-- Only inserts when the tables are empty, so it is safe to run more than once.
insert into public.banks (name, short_name, branch, contact_person, phone, color, rate, products)
select * from (values
${banks.join(',\n')}
) v where not exists (select 1 from public.banks);

insert into public.vehicles (stock_code, brand, model, category, condition, year, price, location, fuel, power, transmission, usage, owners, color, specs, description, featured, finance_available, status, listed_at)
select stock_code, brand, model, category::public.vehicle_category, condition::public.vehicle_condition, year, price, location, fuel, power, transmission, usage, owners, color, specs, description, featured, finance_available, status::public.vehicle_status, listed_at
from (values
${vehicles.join(',\n')}
) v(stock_code, brand, model, category, condition, year, price, location, fuel, power, transmission, usage, owners, color, specs, description, featured, finance_available, status, listed_at)
where not exists (select 1 from public.vehicles);
`;
writeFileSync(new URL('../supabase/starter_catalog.sql', import.meta.url), sql);
console.log(`supabase/starter_catalog.sql written (${(sql.length / 1024).toFixed(1)} KB)`);
