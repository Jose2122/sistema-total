import fs from 'fs';

const env = fs.readFileSync('.env', 'utf8');
const url = env.match(/VITE_SUPABASE_URL=(.*)/)?.[1]?.trim().replace(/['"]/g, '');
const key = env.match(/VITE_SUPABASE_ANON_KEY=(.*)/)?.[1]?.trim().replace(/['"]/g, '');

async function testSelect() {
  const cols = 'id, correlativo_req, fecha_emision, created_at, solicitante, gerencia, centro_costo, prioridad, estado_aprobacion, motivo_rechazo, items, facturas_url, firma_gerente, firma_gerente_general, firma_gerente_proyecto, aprobado_gerente_area, aprobado_gerente_general, aprobado_gerente_proyecto, n_aprobacion_area, n_aprobacion_general, n_aprobacion_proyecto, f_aprobacion_area, f_aprobacion_general, f_aprobacion_proyecto, user_id';
  
  const res = await fetch(`${url}/rest/v1/requisiciones?select=${cols}&order=id.desc&limit=5`, {
    headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
  });
  const data = await res.json();
  console.log('Result:', res.status, Array.isArray(data) ? `Loaded ${data.length} reqs!` : data);
}

testSelect().catch(console.error);

