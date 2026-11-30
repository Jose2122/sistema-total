import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

let env = {};
fs.readFileSync('.env', 'utf-8').split('\n').forEach(line => {
  const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
  if (match) env[match[1]] = (match[2] || '').trim().replace(/^['"]|['"]$/g, '');
});

const supabase = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);

async function main() {
  const { data: auth, error: aErr } = await supabase.auth.signInWithPassword({
    email: 'cvega@totalclean.com',
    password: '123456'
  });
  if (aErr) {
    console.error('Auth error:', aErr);
    return;
  }

  const { data: perfiles } = await supabase.from('perfiles').select('*');
  const jorge = (perfiles || []).filter(p => `${p.nombre} ${p.apellido}`.toLowerCase().includes('urdaneta') || (p.correo||'').toLowerCase().includes('urdaneta') || (p.nombre||'').toLowerCase().includes('jorge'));
  console.log('--- JORGE ---');
  console.log(jorge.map(p => ({ id: p.id, nombre: p.nombre, apellido: p.apellido, correo: p.correo, rol: p.rol, depto: p.departamento })));

  const carlos = (perfiles || []).filter(p => `${p.nombre} ${p.apellido}`.toLowerCase().includes('delgado') || (p.correo||'').toLowerCase().includes('delgado') || (p.nombre||'').toLowerCase().includes('carlos'));
  console.log('--- CARLOS ---');
  console.log(carlos.map(p => ({ id: p.id, nombre: p.nombre, apellido: p.apellido, correo: p.correo, rol: p.rol, depto: p.departamento })));

  const { data: tickets } = await supabase
    .from('tickets_directos')
    .select('id, codigo_control, status, usuario_id, gerente_nombre, aprobador_id, departamento, centro_costo, total_usd')
    .order('id', { ascending: false })
    .limit(10);
  console.log('--- ÚLTIMOS 10 TICKETS ---');
  console.log(tickets);
}

main().catch(console.error);
