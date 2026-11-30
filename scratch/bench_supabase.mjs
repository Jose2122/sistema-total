import fs from 'fs';

const env = fs.readFileSync('.env', 'utf8');
const url = env.match(/VITE_SUPABASE_URL=(.*)/)?.[1]?.trim().replace(/['"]/g, '');
const key = env.match(/VITE_SUPABASE_ANON_KEY=(.*)/)?.[1]?.trim().replace(/['"]/g, '');

async function testEndpoint(label, path) {
  const start = performance.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(`${url}/rest/v1/${path}`, {
      headers: { 'apikey': key, 'Authorization': `Bearer ${key}` },
      signal: controller.signal
    });
    const text = await res.text();
    const ms = Math.round(performance.now() - start);
    let count = 'N/A';
    try {
      const json = JSON.parse(text);
      if (Array.isArray(json)) count = json.length;
    } catch {
      // ignore
    }
    const kb = (Buffer.byteLength(text, 'utf8') / 1024).toFixed(1);
    console.log(`[${res.status}] ${label}: ${ms} ms | ${count} filas | ${kb} KB`);
  } catch (err) {
    const ms = Math.round(performance.now() - start);
    console.log(`[ERR] ${label}: ${ms} ms | ${err.name}: ${err.message}`);
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  console.log('Probando tiempos de respuesta en Supabase...');
  await testEndpoint('1. cat_gerencias (catálogo)', 'cat_gerencias?select=id,nombre&limit=50');
  await testEndpoint('2. ordenes_compra (últimas 100)', 'ordenes_compra?select=id,numero_odc,estatus_pago,total_general&order=id.desc&limit=100');
  await testEndpoint('3. tickets_directos (últimos 100)', 'tickets_directos?select=id,codigo_control,status,total_usd&order=fecha_emision.desc&limit=100');
  await testEndpoint('4. partidas_fondos (últimas 200)', 'partidas_fondos?select=id,solicitud_id,status&limit=200');
  await testEndpoint('5. requisiciones cabecera (400)', 'requisiciones?select=id,correlativo_req,fecha_emision,estado_aprobacion&order=fecha_emision.desc&limit=400');
  await testEndpoint('6. requisiciones SIN facturas_url (400)', 'requisiciones?select=id,correlativo_req,fecha_emision,estado_aprobacion,items&order=fecha_emision.desc&limit=400');
  await testEndpoint('7. requisiciones SIN items (400)', 'requisiciones?select=id,correlativo_req,fecha_emision,estado_aprobacion,facturas_url&order=fecha_emision.desc&limit=400');
}

main();
