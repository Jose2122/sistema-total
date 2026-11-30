import fs from 'fs';

const env = fs.readFileSync('.env', 'utf8');
const url = env.match(/VITE_SUPABASE_URL=(.*)/)?.[1]?.trim().replace(/['"]/g, '');
const key = env.match(/VITE_SUPABASE_ANON_KEY=(.*)/)?.[1]?.trim().replace(/['"]/g, '');

async function checkRecentReqs() {
  const res = await fetch(`${url}/rest/v1/requisiciones?select=id,correlativo_req,created_at,facturas_url&order=created_at.desc&limit=100`, {
    headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
  });
  const data = await res.json();
  const report = data.map(r => {
    const raw = JSON.stringify(r.facturas_url || []);
    let target = 'VACIO';
    if (raw.includes('sitc.totalclean.com.ve')) target = 'VPS';
    else if (raw.includes('supabase.co')) target = 'SUPABASE';
    return { req: r.correlativo_req, date: r.created_at?.slice(0, 16), target, count: r.facturas_url?.length || 0 };
  });
  console.table(report.slice(0, 50));
}
checkRecentReqs();

