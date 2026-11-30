import fs from 'fs';

const env = fs.readFileSync('.env', 'utf8');
const url = env.match(/VITE_SUPABASE_URL=(.*)/)?.[1]?.trim().replace(/['"]/g, '');
const key = env.match(/VITE_SUPABASE_ANON_KEY=(.*)/)?.[1]?.trim().replace(/['"]/g, '');

async function run() {
  const res = await fetch(`${url}/rest/v1/requisiciones?solicitante=ilike.%25Jarlen%25&select=id,correlativo_req,solicitante,user_id,created_at`, {
    headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
  });
  console.log("Requisiciones de Jarlen:", await res.json());
}
run();
