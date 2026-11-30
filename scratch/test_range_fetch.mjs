import fs from 'fs';

const env = fs.readFileSync('.env', 'utf8');
const url = env.match(/VITE_SUPABASE_URL=(.*)/)?.[1]?.trim().replace(/['"]/g, '');
const key = env.match(/VITE_SUPABASE_ANON_KEY=(.*)/)?.[1]?.trim().replace(/['"]/g, '');

async function fetchAllRequisicionesCompras() {
  let all = [];
  let from = 0;
  const batchSize = 1000;
  while (true) {
    const to = from + batchSize - 1;
    const res = await fetch(`${url}/rest/v1/requisiciones?estado_aprobacion=eq.aprobado_final&correlativo_req=neq.SYS-PROVEEDORES-CENTRAL&select=id,correlativo_req,fecha_emision&order=fecha_emision.desc`, {
      headers: {
        'apikey': key,
        'Authorization': `Bearer ${key}`,
        'Range': `${from}-${to}`
      }
    });
    const batch = await res.json();
    if (!Array.isArray(batch) || batch.length === 0) break;
    all.push(...batch);
    if (batch.length < batchSize) break;
    from += batchSize;
  }
  console.log(`Total descargado con paginación Range: ${all.length}`);
  const roxy108 = all.find(r => r.id === 1725);
  console.log('¿Está RR-SEG-26-0108?:', roxy108);
}
fetchAllRequisicionesCompras();
