import fs from 'fs';
import path from 'path';

const env = fs.readFileSync('.env', 'utf8');
const url = env.match(/VITE_SUPABASE_URL=(.*)/)?.[1]?.trim().replace(/['"]/g, '');
const key = env.match(/VITE_SUPABASE_ANON_KEY=(.*)/)?.[1]?.trim().replace(/['"]/g, '');

async function fetchAll(table, select = '*') {
  let all = [];
  let page = 0;
  const limit = 500;
  while (true) {
    const res = await fetch(`${url}/rest/v1/${table}?select=${select}&limit=${limit}&offset=${page * limit}`, {
      headers: {
        'apikey': key,
        'Authorization': `Bearer ${key}`
      }
    });
    const data = await res.json();
    if (!data || !Array.isArray(data)) {
      console.error(`Error or non-array for table ${table}:`, data);
      break;
    }
    if (data.length === 0) break;
    all = all.concat(data);
    if (data.length < limit) break;
    page++;
  }
  return all;
}

async function run() {
  console.log('Fetching requisiciones...');
  const reqs = await fetchAll('requisiciones', 'id,correlativo_req,created_at,fecha_emision,estatus,prioridad,gerencia,solicitante,items');
  console.log(`Total requisiciones: ${reqs.length}`);

  console.log('Fetching solicitudes_fondos...');
  const fondos = await fetchAll('solicitudes_fondos', 'id,codigo,created_at,monto_total,estado_aprobacion,departamento');
  console.log(`Total solicitudes_fondos: ${fondos.length}`);

  console.log('Fetching ordenes_compra...');
  const odcs = await fetchAll('ordenes_compra', 'id,numero_odc,created_at,fecha_emision,total_general,total,estatus_pago,status_pago,tipo_pago,estado_aprobacion');
  console.log(`Total ordenes_compra: ${odcs.length}`);

  console.log('Fetching proveedores...');
  const provs = await fetchAll('proveedores', 'id,razon_social,rif,condicion_pago,dias_credito');
  console.log(`Total proveedores: ${provs.length}`);

  // Month bucket helper (2026-06, 2026-07, 2026-08, 2026-09, 2026-10)
  const months = ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10'];

  const stats = {};
  months.forEach(m => {
    stats[m] = {
      reqs: 0,
      reqsAprobadas: 0,
      reqsEnProceso: 0,
      reqsRechazadas: 0,
      fondos: 0,
      fondosMonto: 0,
      odcs: 0,
      odcsMonto: 0,
      leadTimesHours: [],
      deptos: {}
    };
  });

  reqs.forEach(r => {
    const d = r.created_at || r.fecha_emision;
    if (!d) return;
    const m = d.substring(0, 7);
    if (!stats[m]) stats[m] = { reqs: 0, reqsAprobadas: 0, reqsEnProceso: 0, reqsRechazadas: 0, fondos: 0, fondosMonto: 0, odcs: 0, odcsMonto: 0, leadTimesHours: [], deptos: {} };
    stats[m].reqs++;

    const st = (r.estatus || '').toLowerCase();
    if (st.includes('completad') || st.includes('aprob') || st.includes('finaliz')) {
      stats[m].reqsAprobadas++;
    } else if (st.includes('rechaz') || st.includes('anul')) {
      stats[m].reqsRechazadas++;
    } else {
      stats[m].reqsEnProceso++;
    }

    const depto = r.gerencia || 'Otros';
    stats[m].deptos[depto] = (stats[m].deptos[depto] || 0) + 1;

    // Items lead time calculation
    let items = [];
    try {
      items = typeof r.items === 'string' ? JSON.parse(r.items) : (r.items || []);
    } catch (e) {}
    if (Array.isArray(items)) {
      items.forEach(it => {
        if (it && it.fecha_compra && r.created_at) {
          const t1 = new Date(r.created_at).getTime();
          const t2 = new Date(it.fecha_compra).getTime();
          if (t2 > t1 && t2 - t1 < 30 * 24 * 3600 * 1000) {
            stats[m].leadTimesHours.push((t2 - t1) / (1000 * 3600));
          }
        }
      });
    }
  });

  fondos.forEach(f => {
    const d = f.created_at;
    if (!d) return;
    const m = d.substring(0, 7);
    if (!stats[m]) stats[m] = { reqs: 0, reqsAprobadas: 0, reqsEnProceso: 0, reqsRechazadas: 0, fondos: 0, fondosMonto: 0, odcs: 0, odcsMonto: 0, leadTimesHours: [], deptos: {} };
    stats[m].fondos++;
    stats[m].fondosMonto += Number(f.monto_total || 0);
  });

  odcs.forEach(o => {
    const d = o.created_at || o.fecha_emision;
    if (!d) return;
    const m = d.substring(0, 7);
    if (!stats[m]) stats[m] = { reqs: 0, reqsAprobadas: 0, reqsEnProceso: 0, reqsRechazadas: 0, fondos: 0, fondosMonto: 0, odcs: 0, odcsMonto: 0, leadTimesHours: [], deptos: {} };
    stats[m].odcs++;
    stats[m].odcsMonto += Number(o.total_general || o.total || 0);
  });

  console.log('\n=== STATS POR MES ===');
  for (const m of months) {
    const s = stats[m] || {};
    const avgLeadHours = s.leadTimesHours && s.leadTimesHours.length > 0
      ? (s.leadTimesHours.reduce((a, b) => a + b, 0) / s.leadTimesHours.length).toFixed(1)
      : 'N/A';
    console.log(`\nMes: ${m}`);
    console.log(`  Requisiciones: ${s.reqs} (Aprobadas: ${s.reqsAprobadas}, En Proceso: ${s.reqsEnProceso}, Rechazadas/Anuladas: ${s.reqsRechazadas})`);
    console.log(`  Lead Time Promedio (Horas a compra): ${avgLeadHours} hrs (${avgLeadHours !== 'N/A' ? (avgLeadHours / 24).toFixed(1) + ' días' : ''})`);
    console.log(`  Solicitudes de Fondos: ${s.fondos} (Total $: ${s.fondosMonto.toFixed(2)})`);
    console.log(`  Ordenes de Compra: ${s.odcs} (Total $: ${s.odcsMonto.toFixed(2)})`);
    console.log(`  Departamentos top:`, Object.entries(s.deptos).sort((a,b) => b[1] - a[1]).slice(0, 5));
  }
}

run().catch(console.error);
