import fs from 'fs';

const env = fs.readFileSync('.env', 'utf8');
const url = env.match(/VITE_SUPABASE_URL=(.*)/)?.[1]?.trim().replace(/['"]/g, '');
const key = env.match(/VITE_SUPABASE_ANON_KEY=(.*)/)?.[1]?.trim().replace(/['"]/g, '');

async function findRemainingSupabase() {
  const res = await fetch(`${url}/rest/v1/requisiciones?select=id,correlativo_req,created_at,facturas_url&order=created_at.desc&limit=300`, {
    headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
  });
  const data = await res.json();
  const unmigrated = [];
  for (const r of data) {
    const raw = JSON.stringify(r.facturas_url || '');
    if (raw.includes('supabase.co')) {
      unmigrated.push({ req: r.correlativo_req, created_at: r.created_at, id: r.id });
    }
  }
  console.log('Total requisiciones recientes con supabase.co:', unmigrated.length);
  console.log(unmigrated.slice(0, 15));
}
findRemainingSupabase();

