import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

let env = {};
fs.readFileSync('.env.local', 'utf-8').split('\n').forEach(line => {
  const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
  if (match) env[match[1]] = (match[2] || '').trim().replace(/^['"]|['"]$/g, '');
});

const supabase = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);

async function main() {
  const { data: auth, error: aErr } = await supabase.auth.signInWithPassword({
    email: 'tostitomas@gmail.com',
    password: '123456'
  });

  if (aErr) {
    console.error("Auth error:", aErr.message);
    return;
  }
  console.log("Logged in as tostitomas@gmail.com!");

  // 1. Buscar Perla Delgado
  const { data: perfiles } = await supabase.from('perfiles').select('*');
  console.log("Total perfiles:", perfiles?.length);
  const perlas = (perfiles || []).filter(p => 
    `${p.nombre} ${p.apellido}`.toLowerCase().includes('perla') || 
    `${p.nombre} ${p.apellido}`.toLowerCase().includes('delgado') ||
    (p.correo || '').toLowerCase().includes('perla')
  );
  console.log("--- PERFILES PERLA / DELGADO ---");
  console.log(perlas.map(p => ({
    id: p.id,
    nombre: p.nombre,
    apellido: p.apellido,
    correo: p.correo,
    rol: p.rol,
    departamento: p.departamento,
    obras: p.obras_asignadas,
    permisos_modulos: p.permisos_modulos,
    capacidades: p.capacidades
  })));

  // 2. Buscar tickets con 187
  const { data: allTickets } = await supabase
    .from('tickets_directos')
    .select('*')
    .order('id', { ascending: false })
    .limit(400);

  console.log(`Total tickets: ${allTickets?.length}`);

  const match187 = (allTickets || []).filter(t => 
    String(t.id) === '187' ||
    String(t.codigo_control || '').includes('187') ||
    String(t.codigo_ticket || '').includes('187') ||
    Math.round(Number(t.total_usd || 0)) === 187 ||
    Math.round(Number(t.monto || 0)) === 187 ||
    Math.round(Number(t.monto_total || 0)) === 187 ||
    (t.items || []).some(it => String(it.total || it.monto || '').includes('187'))
  );

  console.log("--- TICKETS COINCIDENTES CON 187 ---");
  console.log(match187);

  // 3. Buscar tickets de adm mcbo
  const matchMcbo = (allTickets || []).filter(t => 
    (t.departamento || '').toLowerCase().includes('mcbo') ||
    (t.departamento || '').toLowerCase().includes('maracaibo') ||
    (t.centro_costo || '').toLowerCase().includes('mcbo') ||
    (t.centro_costo || '').toLowerCase().includes('maracaibo')
  );
  console.log("--- ULTIMOS 5 TICKETS MCBO ---");
  console.log(matchMcbo.slice(0, 5).map(t => ({
    id: t.id,
    codigo: t.codigo_control || t.codigo_ticket,
    status: t.status,
    total_usd: t.total_usd,
    monto: t.monto,
    departamento: t.departamento,
    centro_costo: t.centro_costo,
    solicitante: t.solicitante,
    usuario_id: t.usuario_id,
    gerente_nombre: t.gerente_nombre,
    aprobador_id: t.aprobador_id,
    fecha_emision: t.fecha_emision
  })));
}

main().catch(console.error);
