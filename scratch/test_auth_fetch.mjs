import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

const env = fs.readFileSync('.env', 'utf8');
const url = env.match(/VITE_SUPABASE_URL=(.*)/)?.[1]?.trim().replace(/['"]/g, '');
const key = env.match(/VITE_SUPABASE_ANON_KEY=(.*)/)?.[1]?.trim().replace(/['"]/g, '');

const supabase = createClient(url, key);

async function run() {
  const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
    email: 'tostitomas@gmail.com',
    password: '123456'
  });
  if (authError) {
    console.error('Auth error:', authError);
    return;
  }
  console.log('Logged in as tostitomas@gmail.com');

  const { count: cReq, data: dReq } = await supabase.from('requisiciones').select('id, correlativo_req, created_at, fecha_emision, estado_aprobacion, status_compra, gerencia, dias_totales_proceso, dias_en_aprobacion, dias_en_compra, sla_cumplimiento, total_ejecutado, items', { count: 'exact' });
  console.log(`Requisiciones count: ${cReq || (dReq ? dReq.length : 0)}`);

  const { count: cFondos, data: dFondos } = await supabase.from('solicitudes_fondos').select('*', { count: 'exact' });
  console.log(`Solicitudes Fondos count: ${cFondos || (dFondos ? dFondos.length : 0)}`);
  if (dFondos && dFondos.length > 0) {
    console.log('Sample Solicitudes Fondos keys:', Object.keys(dFondos[0]));
  }

  const { count: cOdc, data: dOdc } = await supabase.from('ordenes_compra').select('*', { count: 'exact' });
  console.log(`Ordenes Compra count: ${cOdc || (dOdc ? dOdc.length : 0)}`);
  if (dOdc && dOdc.length > 0) {
    console.log('Sample ODC keys:', Object.keys(dOdc[0]));
  }

  const { count: cProv, data: dProv } = await supabase.from('proveedores').select('*', { count: 'exact' });
  console.log(`Proveedores count: ${cProv || (dProv ? dProv.length : 0)}`);
}

run().catch(console.error);
