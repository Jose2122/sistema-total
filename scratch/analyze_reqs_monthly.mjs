import fs from 'fs';

const env = fs.readFileSync('.env', 'utf8');
const url = env.match(/VITE_SUPABASE_URL=(.*)/)?.[1]?.trim().replace(/['"]/g, '');
const key = env.match(/VITE_SUPABASE_ANON_KEY=(.*)/)?.[1]?.trim().replace(/['"]/g, '');

async function run() {
  let allReqs = [];
  let page = 0;
  const limit = 500;
  while (true) {
    const res = await fetch(`${url}/rest/v1/requisiciones?select=id,correlativo_req,created_at,fecha_emision,estado_aprobacion,status_compra,gerencia,solicitante,prioridad,dias_totales_proceso,dias_en_aprobacion,dias_en_compra,sla_cumplimiento,f_inicio_compras,f_finalizado,fecha_aprobacion_final,total_ejecutado,items,total_bs&limit=${limit}&offset=${page * limit}&order=id.asc`, {
      headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
    });
    const data = await res.json();
    if (!data || !Array.isArray(data) || data.length === 0) break;
    allReqs = allReqs.concat(data);
    if (data.length < limit) break;
    page++;
  }

  console.log(`Total Requisiciones extraídas: ${allReqs.length}`);

  const monthly = {};
  allReqs.forEach(r => {
    const d = r.created_at || r.fecha_emision;
    if (!d) return;
    const m = d.substring(0, 7);
    if (!monthly[m]) {
      monthly[m] = {
        total: 0,
        aprobadas: 0,
        enProceso: 0,
        rechazadas: 0,
        gerencias: {},
        prioridades: {},
        leadTimeDias: [],
        diasAprobacion: [],
        diasCompra: [],
        itemsCount: 0,
        montoTotalEjecutado: 0,
        conFactura: 0,
        compradores: {}
      };
    }
    const s = monthly[m];
    s.total++;

    const st = (r.estado_aprobacion || r.status_compra || '').toLowerCase();
    if (st.includes('aprob') || st.includes('complet') || st.includes('finaliz')) {
      s.aprobadas++;
    } else if (st.includes('rechaz') || st.includes('anul')) {
      s.rechazadas++;
    } else {
      s.enProceso++;
    }

    const g = r.gerencia || 'No especificada';
    s.gerencias[g] = (s.gerencias[g] || 0) + 1;

    const p = r.prioridad || 'NORMAL';
    s.prioridades[p] = (s.prioridades[p] || 0) + 1;

    if (r.dias_totales_proceso != null && Number(r.dias_totales_proceso) > 0) {
      s.leadTimeDias.push(Number(r.dias_totales_proceso));
    } else if (r.f_finalizado && r.created_at) {
      const diff = (new Date(r.f_finalizado) - new Date(r.created_at)) / (1000 * 3600 * 24);
      if (diff > 0 && diff < 60) s.leadTimeDias.push(diff);
    }

    if (r.dias_en_aprobacion != null && Number(r.dias_en_aprobacion) > 0) {
      s.diasAprobacion.push(Number(r.dias_en_aprobacion));
    } else if (r.fecha_aprobacion_final && r.created_at) {
      const diff = (new Date(r.fecha_aprobacion_final) - new Date(r.created_at)) / (1000 * 3600 * 24);
      if (diff > 0 && diff < 30) s.diasAprobacion.push(diff);
    }

    let items = [];
    try {
      items = typeof r.items === 'string' ? JSON.parse(r.items) : (r.items || []);
    } catch (e) {}
    if (Array.isArray(items)) {
      s.itemsCount += items.length;
      items.forEach(it => {
        if (it && it.factura_num) s.conFactura++;
        if (it && it.usuario_nombre) {
          s.compradores[it.usuario_nombre] = (s.compradores[it.usuario_nombre] || 0) + 1;
        }
      });
    }

    if (r.total_ejecutado != null) {
      s.montoTotalEjecutado += Number(r.total_ejecutado) || 0;
    }
  });

  console.log('\n=== REPORTE MENSUAL REQUISICIONES ===');
  Object.keys(monthly).sort().forEach(m => {
    const s = monthly[m];
    const avgLead = s.leadTimeDias.length ? (s.leadTimeDias.reduce((a,b)=>a+b,0)/s.leadTimeDias.length).toFixed(1) : 'N/A';
    const avgAprob = s.diasAprobacion.length ? (s.diasAprobacion.reduce((a,b)=>a+b,0)/s.diasAprobacion.length).toFixed(1) : 'N/A';
    console.log(`\n--- MES ${m} ---`);
    console.log(`  Total Requisiciones: ${s.total}`);
    console.log(`  Estado: Aprobadas/Completadas: ${s.aprobadas} (${((s.aprobadas/s.total)*100).toFixed(1)}%), En Proceso: ${s.enProceso} (${((s.enProceso/s.total)*100).toFixed(1)}%), Rechazadas: ${s.rechazadas} (${((s.rechazadas/s.total)*100).toFixed(1)}%)`);
    console.log(`  Lead Time Total Promedio: ${avgLead} días`);
    console.log(`  Tiempo Aprobación Promedio: ${avgAprob} días`);
    console.log(`  Renglones/Items procesados: ${s.itemsCount}`);
    console.log(`  Monto Total Ejecutado $: ${s.montoTotalEjecutado.toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
    console.log(`  Gerencias:`, s.gerencias);
  });
}

run().catch(console.error);
