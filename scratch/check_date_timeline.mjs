import fs from 'fs';

const env = fs.readFileSync('.env', 'utf8');
const url = env.match(/VITE_SUPABASE_URL=(.*)/)?.[1]?.trim().replace(/['"]/g, '');
const key = env.match(/VITE_SUPABASE_ANON_KEY=(.*)/)?.[1]?.trim().replace(/['"]/g, '');

async function checkDateTimeline() {
  const res = await fetch(`${url}/rest/v1/requisiciones?select=id,correlativo_req,created_at,facturas_url&created_at=gte.2026-11-17T00:00:00&order=created_at.asc`, {
    headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
  });
  const data = await res.json();
  let vpsAfter20 = 0, subAfter20 = 0;
  for (const r of data) {
    const raw = JSON.stringify(r.facturas_url || '');
    const isVps = raw.includes('sitc.totalclean.com.ve');
    const isSub = raw.includes('supabase.co');
    if (r.created_at >= '2026-11-20T18:55:00') {
      if (isVps) vpsAfter20++;
      if (isSub) subAfter20++;
    }
  }
  console.log('Desde el 20-Nov 18:55 hasta hoy 23-Nov:');
  console.log({ vpsAfter20, subAfter20 });
}
checkDateTimeline();

