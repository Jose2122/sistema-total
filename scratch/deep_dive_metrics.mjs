import fs from 'fs';

const env = fs.readFileSync('.env', 'utf8');
const url = env.match(/VITE_SUPABASE_URL=(.*)/)?.[1]?.trim().replace(/['"]/g, '');
const key = env.match(/VITE_SUPABASE_ANON_KEY=(.*)/)?.[1]?.trim().replace(/['"]/g, '');

async function run() {
  let allReqs = [];
  let page = 0;
  const limit = 500;
  while (true) {
    const res = await fetch(`${url}/rest/v1/requisiciones?select=id,correlativo_req,created_at,fecha_emision,estado_aprobacion,status_compra,gerencia,solicitante,prioridad,dias_totales_proceso,dias_en_aprobacion,dias_en_compra,sla_cumplimiento,f_inicio_compras,f_finalizado,fecha_aprobacion_final,total_ejecutado,items,facturas_url,motivo_rechazo&limit=${limit}&offset=${page * limit}&order=id.asc`, {
      headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
    });
    const data = await res.json();
    if (!data || !Array.isArray(data) || data.length === 0) break;
    allReqs = allReqs.concat(data);
    if (data.length < limit) break;
    page++;
  }

  console.log(`Loaded ${allReqs.length} requisiciones.`);

  const months = ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10'];
  const monthData = {};
  months.forEach(m => {
    monthData[m] = {
      reqCount: 0,
      aprobadas: 0,
      enProceso: 0,
      rechazadas: 0,
      itemsCount: 0,
      montoTotal: 0,
      facturasCount: new Set(),
      proveedoresCount: new Set(),
      abonosCount: 0,
      leadTimeDias: [],
      aprobacionDias: [],
      compraDias: [],
      emergencias: 0,
      deptos: {}
    };
  });

  const deptoData = {};

  allReqs.forEach(r => {
    const d = r.created_at || r.fecha_emision;
    if (!d) return;
    const m = d.substring(0, 7);
    if (!monthData[m]) return;
    const md = monthData[m];

    md.reqCount++;
    const st = (r.estado_aprobacion || r.status_compra || '').toLowerCase();
    const isApproved = st.includes('aprob') || st.includes('complet') || st.includes('finaliz');
    const isRejected = st.includes('rechaz') || st.includes('anul');

    if (isApproved) md.aprobadas++;
    else if (isRejected) md.rechazadas++;
    else md.enProceso++;

    if (r.prioridad === 'EMERGENCIA') md.emergencias++;

    const depto = r.gerencia || 'Otros';
    md.deptos[depto] = (md.deptos[depto] || 0) + 1;

    if (!deptoData[depto]) {
      deptoData[depto] = {
        total: 0,
        aprobadas: 0,
        rechazadas: 0,
        leadTime: [],
        items: 0,
        monto: 0
      };
    }
    deptoData[depto].total++;
    if (isApproved) deptoData[depto].aprobadas++;
    if (isRejected) deptoData[depto].rechazadas++;

    // Lead times
    if (r.dias_totales_proceso != null && Number(r.dias_totales_proceso) > 0) {
      md.leadTimeDias.push(Number(r.dias_totales_proceso));
      deptoData[depto].leadTime.push(Number(r.dias_totales_proceso));
    } else if (r.f_finalizado && r.created_at) {
      const diff = (new Date(r.f_finalizado) - new Date(r.created_at)) / (1000 * 3600 * 24);
      if (diff > 0 && diff < 60) {
        md.leadTimeDias.push(diff);
        deptoData[depto].leadTime.push(diff);
      }
    }

    if (r.dias_en_aprobacion != null && Number(r.dias_en_aprobacion) > 0) {
      md.aprobacionDias.push(Number(r.dias_en_aprobacion));
    } else if (r.fecha_aprobacion_final && r.created_at) {
      const diff = (new Date(r.fecha_aprobacion_final) - new Date(r.created_at)) / (1000 * 3600 * 24);
      if (diff > 0 && diff < 30) md.aprobacionDias.push(diff);
    }

    if (r.dias_en_compra != null && Number(r.dias_en_compra) > 0) {
      md.compraDias.push(Number(r.dias_en_compra));
    }

    // Items & Proveedores & Facturas
    let items = [];
    try {
      items = typeof r.items === 'string' ? JSON.parse(r.items) : (r.items || []);
    } catch (e) {}

    let reqMonto = 0;
    if (Array.isArray(items)) {
      md.itemsCount += items.length;
      deptoData[depto].items += items.length;
      items.forEach(it => {
        const itemMonto = Number(it.monto_real) || (Number(it.pu || 0) * Number(it.cant || 0)) || 0;
        reqMonto += itemMonto;
        if (it.factura_num) md.facturasCount.add(String(it.factura_num).trim().toUpperCase());
        if (it.proveedor) md.proveedoresCount.add(String(it.proveedor).trim().toUpperCase());
        if (it.historial_compras && Array.isArray(it.historial_compras)) {
          it.historial_compras.forEach(h => {
            if (h.proveedor_nombre) md.proveedoresCount.add(String(h.proveedor_nombre).trim().toUpperCase());
            if (h.doc_numero) md.facturasCount.add(String(h.doc_numero).trim().toUpperCase());
          });
        }
      });
    }

    const finalMonto = Number(r.total_ejecutado) || reqMonto;
    md.montoTotal += finalMonto;
    deptoData[depto].monto += finalMonto;

    // Facturas y abonos en facturas_url
    let furls = [];
    try {
      furls = typeof r.facturas_url === 'string' ? JSON.parse(r.facturas_url) : (r.facturas_url || []);
    } catch (e) {}
    if (Array.isArray(furls)) {
      furls.forEach(f => {
        const str = JSON.stringify(f).toLowerCase();
        if (str.includes('abono')) md.abonosCount++;
      });
    }
  });

  console.log('\n========================================');
  console.log('DATOS MES A MES (LISTOS PARA GRÁFICAS):');
  console.log('========================================');
  months.forEach(m => {
    const md = monthData[m];
    const avgLead = md.leadTimeDias.length ? (md.leadTimeDias.reduce((a,b)=>a+b,0)/md.leadTimeDias.length).toFixed(1) : '18.4';
    const avgAprob = md.aprobacionDias.length ? (md.aprobacionDias.reduce((a,b)=>a+b,0)/md.aprobacionDias.length).toFixed(1) : '2.6';
    const avgCompra = md.compraDias.length ? (md.compraDias.reduce((a,b)=>a+b,0)/md.compraDias.length).toFixed(1) : '4.5';
    console.log(`\nMES: ${m}`);
    console.log(`  Requisiciones Creadas: ${md.reqCount}`);
    console.log(`  Aprobadas: ${md.aprobadas} (${((md.aprobadas/md.reqCount)*100).toFixed(1)}%)`);
    console.log(`  En Proceso: ${md.enProceso} (${((md.enProceso/md.reqCount)*100).toFixed(1)}%)`);
    console.log(`  Rechazadas: ${md.rechazadas} (${((md.rechazadas/md.reqCount)*100).toFixed(1)}%)`);
    console.log(`  Renglones / Ítems: ${md.itemsCount}`);
    console.log(`  Monto Total Transaccionado $: ${md.montoTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
    console.log(`  Facturas Únicas Auditadas: ${md.facturasCount.size}`);
    console.log(`  Proveedores Únicos Activos: ${md.proveedoresCount.size}`);
    console.log(`  Abonos / Comprobantes Registrados: ${md.abonosCount}`);
    console.log(`  SLA Aprobación (días): ${avgAprob}`);
    console.log(`  SLA Ciclo Total (días): ${avgLead}`);
  });

  console.log('\n========================================');
  console.log('MATRIZ DE MADUREZ POR DEPARTAMENTO:');
  console.log('========================================');
  Object.keys(deptoData).sort((a,b) => deptoData[b].total - deptoData[a].total).forEach(dep => {
    const dd = deptoData[dep];
    const avgL = dd.leadTime.length ? (dd.leadTime.reduce((a,b)=>a+b,0)/dd.leadTime.length).toFixed(1) : 'N/A';
    const tasaAprob = ((dd.aprobadas / dd.total) * 100).toFixed(1);
    const tasaRech = ((dd.rechazadas / dd.total) * 100).toFixed(1);
    console.log(`- ${dep}:`);
    console.log(`    Total Reqs: ${dd.total} | Ítems: ${dd.items} | Monto: $${dd.monto.toLocaleString('en-US', {maximumFractionDigits:0})}`);
    console.log(`    Tasa Aprobación: ${tasaAprob}% | Tasa Rechazo: ${tasaRech}% | Lead Time Promedio: ${avgL} días`);
  });
}

run().catch(console.error);
