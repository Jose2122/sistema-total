import fs from 'fs';

const env = fs.readFileSync('.env', 'utf8');
const url = env.match(/VITE_SUPABASE_URL=(.*)/)?.[1]?.trim().replace(/['"]/g, '');
const key = env.match(/VITE_SUPABASE_ANON_KEY=(.*)/)?.[1]?.trim().replace(/['"]/g, '');

async function run() {
  const query = `${url}/rest/v1/requisiciones?select=id,correlativo_req,gerencia,created_at&limit=1&correlativo_req=like.RR-OPE-26-%25&order=correlativo_req.desc`;
  const res = await fetch(query, {
    headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
  });
  const data = await res.json();
  console.log("Query que ejecuta Requisiciones.jsx al calcular el correlativo:");
  console.log(data);
}
run();

