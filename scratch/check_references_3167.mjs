import fs from 'fs';

const env = fs.readFileSync('.env', 'utf8');
const url = env.match(/VITE_SUPABASE_URL=(.*)/)?.[1]?.trim().replace(/['"]/g, '');
const key = env.match(/VITE_SUPABASE_ANON_KEY=(.*)/)?.[1]?.trim().replace(/['"]/g, '');

async function run() {
  const odcsRes = await fetch(`${url}/rest/v1/ordenes_compra?requisicion_id=eq.3167&select=id,numero_odc,requisicion_id`, {
    headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
  });
  console.log("ODCs asociadas a requisicion 3167:", await odcsRes.json());
}
run();
