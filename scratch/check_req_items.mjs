import fs from 'fs';

const env = fs.readFileSync('.env', 'utf8');
const url = env.match(/VITE_SUPABASE_URL=(.*)/)?.[1]?.trim().replace(/['"]/g, '');
const key = env.match(/VITE_SUPABASE_ANON_KEY=(.*)/)?.[1]?.trim().replace(/['"]/g, '');

async function checkItemKeys() {
  const res = await fetch(`${url}/rest/v1/requisiciones?select=id,correlativo_req,items,total_bs&order=id.desc&limit=5`, {
    headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
  });
  const data = await res.json();
  data.forEach(r => {
    console.log(`Req ${r.correlativo_req}:`, typeof r.items === 'string' ? JSON.parse(r.items) : r.items);
  });
}

checkItemKeys().catch(console.error);

