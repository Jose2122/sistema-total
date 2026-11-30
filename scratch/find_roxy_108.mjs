import fs from 'fs';

const env = fs.readFileSync('.env', 'utf8');
const url = env.match(/VITE_SUPABASE_URL=(.*)/)?.[1]?.trim().replace(/['"]/g, '');
const key = env.match(/VITE_SUPABASE_ANON_KEY=(.*)/)?.[1]?.trim().replace(/['"]/g, '');

async function findRoxyReq() {
  // Search in requisiciones where correlativo ends with 0108 or 108, or solicitante has Roxy
  const res = await fetch(`${url}/rest/v1/requisiciones?or=(correlativo_req.ilike.%108%,solicitante.ilike.%roxy%)&select=id,correlativo_req,solicitante,gerencia,estado_aprobacion,status_compra,fecha_emision,created_at`, {
    headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
  });
  const data = await res.json();
  console.log('Requisiciones encontradas relacionadas con 108 o Roxy:');
  console.table(data);
}
findRoxyReq();

