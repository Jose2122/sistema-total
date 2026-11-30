import fs from 'fs';

const env = fs.readFileSync('.env', 'utf8');
const url = env.match(/VITE_SUPABASE_URL=(.*)/)?.[1]?.trim().replace(/['"]/g, '');
const key = env.match(/VITE_SUPABASE_ANON_KEY=(.*)/)?.[1]?.trim().replace(/['"]/g, '');

async function findSegReqs() {
  const res = await fetch(`${url}/rest/v1/requisiciones?gerencia=ilike.%seguridad%&correlativo_req=ilike.%0108%&select=*`, {
    headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
  });
  const data = await res.json();
  console.log('Requisiciones de Seguridad con 0108:', data.length);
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

  // All requisiciones where solicitante contains roxy and correlativo contains 108 or similar
  const res2 = await fetch(`${url}/rest/v1/requisiciones?solicitante=ilike.%roxy%&order=created_at.desc&limit=15`, {
    headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
  });
  const data2 = await res2.json();
  console.log('\nÚltimas requisiciones de Roxy:');
  console.table(data2.map(r => ({
    id: r.id,
    correlativo: r.correlativo_req,
    solicitante: r.solicitante,
    estado_aprobacion: r.estado_aprobacion,
    status_compra: r.status_compra,
    created_at: r.created_at
  })));
}
findSegReqs();

