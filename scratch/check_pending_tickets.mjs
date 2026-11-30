import fs from 'fs';

const env = fs.readFileSync('.env', 'utf8');
const url = env.match(/VITE_SUPABASE_URL=(.*)/)?.[1]?.trim().replace(/['"]/g, '');
const key = env.match(/VITE_SUPABASE_ANON_KEY=(.*)/)?.[1]?.trim().replace(/['"]/g, '');

async function checkPendingTickets() {
  const res = await fetch(`${url}/rest/v1/tickets_directos?select=*&limit=1`, {
    headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
  });
  const data = await res.json();
  if (data && data[0]) {
    console.log('Columnas de tickets_directos:', Object.keys(data[0]));
  } else {
    console.log('Error o sin datos:', data);
  }

  const pRes = await fetch(`${url}/rest/v1/perfiles?select=*&limit=5`, {
    headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
  });
  const pData = await pRes.json();
  if (pData && pData[0]) {
    console.log('Columnas de perfiles:', Object.keys(pData[0]));
    console.log('Ejemplo perfiles:', pData.map(p => ({ id: p.id, nombre: p.nombre, rol: p.rol, depto: p.departamento })));
  } else {
    console.log('Perfiles data:', pData);
  }
}
checkPendingTickets();
