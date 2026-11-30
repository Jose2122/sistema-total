import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

const envContent = fs.readFileSync('.env', 'utf8');
const env = {};
envContent.split('\n').forEach(l => {
  const [k, v] = l.split('=');
  if (k && v) env[k.trim()] = v.trim().replace(/"/g, '');
});

const supabase = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);

async function inspectReq() {
  await supabase.auth.signInWithPassword({
    email: 'cvega@totalclean.com',
    password: '123456'
  });

  const { data: reqs } = await supabase.from('requisiciones').select('id, correlativo_req, facturas_url').not('facturas_url', 'is', null).limit(5);
  console.log(JSON.stringify(reqs, null, 2));
}

inspectReq();

