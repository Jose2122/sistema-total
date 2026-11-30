import fs from 'fs';

const env = fs.readFileSync('.env', 'utf8');
const url = env.match(/VITE_SUPABASE_URL=(.*)/)?.[1]?.trim().replace(/['"]/g, '');
const key = env.match(/VITE_SUPABASE_ANON_KEY=(.*)/)?.[1]?.trim().replace(/['"]/g, '');

async function run() {
  const query = `${url}/rest/v1/requisiciones?select=id,correlativo_req,gerencia,solicitante,created_at&correlativo_req=like.%25-0001%25&order=created_at.desc`;
  const res = await fetch(query, {
    headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
  });
  const data = await res.json();
  console.log("Todas las que terminan en 0001:");
  console.table(data);
}
run();

