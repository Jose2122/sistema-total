import fs from 'fs';

const env = fs.readFileSync('.env', 'utf8');
const url = env.match(/VITE_SUPABASE_URL=(.*)/)?.[1]?.trim().replace(/['"]/g, '');
const key = env.match(/VITE_SUPABASE_ANON_KEY=(.*)/)?.[1]?.trim().replace(/['"]/g, '');

async function checkRecent() {
  const queryUrl = `${url}/rest/v1/requisiciones?select=id,correlativo_req,created_at,facturas_url&created_at=gte.2026-11-17T00:00:00&order=created_at.desc&limit=100`;
  const res = await fetch(queryUrl, {
    headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
  });
  const data = await res.json();
  console.log('Requisiciones creadas desde el 17-Nov:', data.length);
  let vpsCount = 0;
  let supabaseCount = 0;
  let emptyCount = 0;
  let supabaseExamples = [];
  for (const r of data) {
    const raw = JSON.stringify(r.facturas_url || '');
    if (raw.includes('supabase.co')) {
      supabaseCount++;
      if (supabaseExamples.length < 3) supabaseExamples.push({ req: r.correlativo_req, date: r.created_at, facturas: r.facturas_url });
    } else if (raw.includes('sitc.totalclean.com.ve')) {
      vpsCount++;
    } else {
      emptyCount++;
    }
  }
  console.log({ vpsCount, supabaseCount, emptyCount });
  if (supabaseExamples.length > 0) {
    console.log('Ejemplos con supabase.co:', JSON.stringify(supabaseExamples, null, 2));
  }

  // Also check tickets_directos
  const ticketsUrl = `${url}/rest/v1/tickets_directos?select=id,correlativo,created_at,factura_url&created_at=gte.2026-11-17T00:00:00&order=created_at.desc&limit=50`;
  const resTickets = await fetch(ticketsUrl, {
    headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
  });
  const dataTickets = await resTickets.json();
  console.log('\nTickets creados desde el 17-Nov:', dataTickets.length);
  let vpsT = 0, subT = 0, emptyT = 0;
  for (const t of dataTickets) {
    const raw = JSON.stringify(t.factura_url || '');
    if (raw.includes('supabase.co')) subT++;
    else if (raw.includes('sitc.totalclean.com.ve')) vpsT++;
    else emptyT++;
  }
  console.log({ vpsT, subT, emptyT });
}
checkRecent();

