import fs from 'fs';

const env = fs.readFileSync('.env', 'utf8');
const url = env.match(/VITE_SUPABASE_URL=(.*)/)?.[1]?.trim().replace(/['"]/g, '');
const key = env.match(/VITE_SUPABASE_ANON_KEY=(.*)/)?.[1]?.trim().replace(/['"]/g, '');

async function checkRecentReqsOrder() {
  const res = await fetch(`${url}/rest/v1/requisiciones?estado_aprobacion=eq.aprobado_final&select=id,correlativo_req,fecha_emision,created_at&order=fecha_emision.desc`, {
    headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
  });
  const data = await res.json();
  const idx = data.findIndex(r => r.id === 1725);
  console.log(`Posición de 1725 (RR-SEG-26-0108) en el query de Compras: ${idx} de un total de ${data.length}`);
}
checkRecentReqsOrder();

