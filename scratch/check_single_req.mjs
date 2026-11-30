import fs from 'fs';

const env = fs.readFileSync('.env', 'utf8');
const url = env.match(/VITE_SUPABASE_URL=(.*)/)?.[1]?.trim().replace(/['"]/g, '');
const key = env.match(/VITE_SUPABASE_ANON_KEY=(.*)/)?.[1]?.trim().replace(/['"]/g, '');

async function checkReq() {
  const res = await fetch(`${url}/rest/v1/requisiciones?correlativo_req=eq.RR-SEG-26-0269&select=id,correlativo_req,facturas_url`, {
    headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
  });
  const data = await res.json();
  console.log('RR-SEG-26-0269:', JSON.stringify(data, null, 2));
}
checkReq();

