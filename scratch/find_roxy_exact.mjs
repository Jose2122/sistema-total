import fs from 'fs';

const env = fs.readFileSync('.env', 'utf8');
const url = env.match(/VITE_SUPABASE_URL=(.*)/)?.[1]?.trim().replace(/['"]/g, '');
const key = env.match(/VITE_SUPABASE_ANON_KEY=(.*)/)?.[1]?.trim().replace(/['"]/g, '');

async function findRoxy108() {
  const res = await fetch(`${url}/rest/v1/requisiciones?solicitante=ilike.%roxy%&select=*`, {
    headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
  });
  const data = await res.json();
  const matched = data.filter(r => (r.correlativo_req || '').includes('108') || String(r.id) === '108' || (r.correlativo_req || '').endsWith('0108'));
  console.log('Filtro Roxy con 108:');
  console.table(matched.map(r => ({
    id: r.id,
    correlativo: r.correlativo_req,
    solicitante: r.solicitante,
    gerencia: r.gerencia,
    estado_aprobacion: r.estado_aprobacion,
    status_compra: r.status_compra,
    fecha_emision: r.fecha_emision
  })));

  // Let's also check all requisiciones with '0108' in correlativo_req across all gerencias
  const resAll108 = await fetch(`${url}/rest/v1/requisiciones?correlativo_req=ilike.%0108%&select=id,correlativo_req,solicitante,gerencia,estado_aprobacion,status_compra`, {
    headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
  });
  const all108 = await resAll108.json();
  console.log('\nTodas las requisiciones con 0108:');
  console.table(all108);

  // Let's also check if there is any roxy req in Seguridad with 0108 in SHA
  const resSha108 = await fetch(`${url}/rest/v1/requisiciones?correlativo_req=ilike.%SHA%&correlativo_req=ilike.%108%&select=id,correlativo_req,solicitante,gerencia,estado_aprobacion,status_compra`, {
    headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
  });
  const sha108 = await resSha108.json();
  console.log('\nRequisiciones SHA con 108:');
  console.table(sha108);
}
findRoxy108();

