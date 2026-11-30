import fs from 'fs';

const env = fs.readFileSync('.env', 'utf8');
const url = env.match(/VITE_SUPABASE_URL=(.*)/)?.[1]?.trim().replace(/['"]/g, '');
const key = env.match(/VITE_SUPABASE_ANON_KEY=(.*)/)?.[1]?.trim().replace(/['"]/g, '');

async function inspectTable(table) {
  const res = await fetch(`${url}/rest/v1/${table}?select=*&limit=1`, {
    headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
  });
  const data = await res.json();
  if (Array.isArray(data) && data.length > 0) {
    console.log(`Table ${table} columns:`, Object.keys(data[0]));
    return Object.keys(data[0]);
  } else {
    console.log(`Table ${table} returned:`, data);
    return [];
  }
}

async function run() {
  await inspectTable('requisiciones');
  await inspectTable('solicitudes_fondos');
  await inspectTable('ordenes_compra');
  await inspectTable('proveedores');
  await inspectTable('tickets_directos');
}

run().catch(console.error);
