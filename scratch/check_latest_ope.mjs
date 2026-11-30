import fs from 'fs';

const env = fs.readFileSync('.env', 'utf8');
const url = env.match(/VITE_SUPABASE_URL=(.*)/)?.[1]?.trim().replace(/['"]/g, '');
const key = env.match(/VITE_SUPABASE_ANON_KEY=(.*)/)?.[1]?.trim().replace(/['"]/g, '');

async function run() {
  const res = await fetch(`${url}/rest/v1/requisiciones?correlativo_req=ilike.RR-OPE-26-%25&select=id,correlativo_req,solicitante,created_at&order=created_at.desc&limit=10`, {
    headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
  });
  const data = await res.json();
  console.log("Ultimas de OPE creadas en el tiempo:");
  console.table(data);
}
run();

