import fs from 'fs';

const env = fs.readFileSync('.env', 'utf8');
const url = env.match(/VITE_SUPABASE_URL=(.*)/)?.[1]?.trim().replace(/['"]/g, '');
const key = env.match(/VITE_SUPABASE_ANON_KEY=(.*)/)?.[1]?.trim().replace(/['"]/g, '');

async function testTickets() {
  const res = await fetch(`${url}/rest/v1/tickets_directos?select=*&limit=1`, {
    headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
  });
  const data = await res.json();
  console.log('Tickets status:', res.status, Array.isArray(data) ? `Found ${data.length}` : data);
  if (Array.isArray(data) && data[0]) {
    console.log('Ticket columns:', Object.keys(data[0]));
  }
}

testTickets().catch(console.error);

