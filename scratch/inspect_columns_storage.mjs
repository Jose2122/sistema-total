import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

const envContent = fs.readFileSync('.env', 'utf8');
const env = {};
envContent.split('\n').forEach(l => {
  const [k, v] = l.split('=');
  if (k && v) env[k.trim()] = v.trim().replace(/"/g, '');
});

const supabase = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);

async function check() {
  const { data: r } = await supabase.from('requisiciones').select('*').limit(1);
  if (r && r[0]) {
    console.log('Columnas de requisiciones:', Object.keys(r[0]));
  }

  const { data: t } = await supabase.from('tickets_directos').select('*').limit(1);
  if (t && t[0]) {
    console.log('Columnas de tickets_directos:', Object.keys(t[0]));
  }

  const { data: o } = await supabase.from('ordenes_compra').select('*').limit(1);
  if (o && o[0]) {
    console.log('Columnas de ordenes_compra:', Object.keys(o[0]));
  }
}

check();

