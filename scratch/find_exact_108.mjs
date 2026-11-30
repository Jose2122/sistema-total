import fs from 'fs';

const env = fs.readFileSync('.env', 'utf8');
const url = env.match(/VITE_SUPABASE_URL=(.*)/)?.[1]?.trim().replace(/['"]/g, '');
const key = env.match(/VITE_SUPABASE_ANON_KEY=(.*)/)?.[1]?.trim().replace(/['"]/g, '');

async function findExact108() {
  const res = await fetch(`${url}/rest/v1/requisiciones?correlativo_req=ilike.%108&select=*`, {
    headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
  });
  const data = await res.json();
  console.log('Requisiciones con correlativo terminado en 108:');
  console.table(data.map(r => ({
    id: r.id,
    correlativo: r.correlativo_req,
    solicitante: r.solicitante,
    gerencia: r.gerencia,
    estado_aprobacion: r.estado_aprobacion,
    status_compra: r.status_compra,
    fecha_emision: r.fecha_emision,
    created_at: r.created_at
  })));
}
findExact108();

