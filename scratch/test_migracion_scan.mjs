import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

const envContent = fs.readFileSync('.env', 'utf8');
const env = {};
envContent.split('\n').forEach(l => {
  const [k, v] = l.split('=');
  if (k && v) env[k.trim()] = v.trim().replace(/"/g, '');
});

const supabase = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);

async function scan() {
  await supabase.auth.signInWithPassword({
    email: 'cvega@totalclean.com',
    password: '123456'
  });

  const { data: reqs } = await supabase.from('requisiciones').select('id, correlativo_req, facturas_url, items').limit(10);
  console.log('Requisiciones con facturas_url:', reqs?.filter(r => r.facturas_url && r.facturas_url.length > 0).length);

  const { data: tickets } = await supabase.from('tickets_directos').select('id, codigo_control, factura_url, items').limit(10);
  console.log('Tickets encontrados:', tickets?.length);
  if (tickets && tickets[0]) {
    console.log('Ejemplo ticket factura_url:', tickets[0].factura_url);
  }

  const { data: odcs } = await supabase.from('ordenes_compra').select('*').limit(2);
  console.log('ODCs columnas:', odcs && odcs[0] ? Object.keys(odcs[0]) : 'ninguna');
}

scan();

