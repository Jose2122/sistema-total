import fs from 'fs';

const env = fs.readFileSync('.env', 'utf8');
const url = env.match(/VITE_SUPABASE_URL=(.*)/)?.[1]?.trim().replace(/['"]/g, '');
const key = env.match(/VITE_SUPABASE_ANON_KEY=(.*)/)?.[1]?.trim().replace(/['"]/g, '');

async function countApprovedReqs() {
  const res = await fetch(`${url}/rest/v1/requisiciones?estado_aprobacion=eq.aprobado_final&select=id`, {
    headers: { 'apikey': key, 'Authorization': `Bearer ${key}`, 'Range': '0-0', 'Prefer': 'count=exact' }
  });
  console.log('Requisiciones aprobadas para Compras (Content-Range):', res.headers.get('content-range'));
}
countApprovedReqs();

