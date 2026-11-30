import fs from 'fs';

const env = fs.readFileSync('.env', 'utf8');
const url = env.match(/VITE_SUPABASE_URL=(.*)/)?.[1]?.trim().replace(/['"]/g, '');
const key = env.match(/VITE_SUPABASE_ANON_KEY=(.*)/)?.[1]?.trim().replace(/['"]/g, '');

async function fetchJson(path) {
  const res = await fetch(`${url}/rest/v1/${path}`, {
    headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
  });
  return res.json();
}

async function main() {
  const odcs = await fetchJson('ordenes_compra?select=id,numero_odc,requisicion_id,requisicion_correlativo,proveedor_nombre,total_general,total,estatus_pago,status_pago,detalles_pago,tipo_pago&order=id.desc&limit=40');
  console.log('ODCs obtenidas:', Array.isArray(odcs) ? odcs.length : odcs);
  if (!Array.isArray(odcs)) return;

  const odcsPagadas = odcs.filter(o => (o.estatus_pago || o.status_pago || '').toUpperCase().includes('PAGADO') || (Array.isArray(o.detalles_pago) && o.detalles_pago.length > 0));
  console.log('ODCs con pago:', odcsPagadas.length);

  for (const odc of odcsPagadas.slice(0, 6)) {
    if (!odc.requisicion_id) continue;
    const reqs = await fetchJson(`requisiciones?id=eq.${odc.requisicion_id}&select=id,correlativo_req,items,facturas_url,status_compra`);
    const r = Array.isArray(reqs) ? reqs[0] : null;
    if (!r) continue;

    const fUrls = Array.isArray(r.facturas_url) ? r.facturas_url : [];
    const abonosReq = fUrls.filter(d => d && (d.tipo === 'abono' || String(d.url || '').toLowerCase().includes('abono_')));
    const items = Array.isArray(r.items) ? r.items : [];
    const itemsConHist = items.filter(it => it.estado_item === 'comprado' || it.estado_item === 'pagado' || (Array.isArray(it.historial_compras) && it.historial_compras.some(h => h && h.tipo !== 'JUSTIFICACION' && h.tipo !== 'ANULACION')));

    console.log(`\nODC ${odc.numero_odc} (id:${odc.id}, req_id:${odc.requisicion_id}, req:${r.correlativo_req}, estatus_odc:${odc.estatus_pago || odc.status_pago}, total:${odc.total_general ?? odc.total}):`);
    console.log(`  detalles_pago en ODC (${(odc.detalles_pago || []).length}):`, (odc.detalles_pago || []).map(a => ({ abono_id: a.abono_id, monto: a.monto, ref: a.referencia, fac: a.factura_num })));
    console.log(`  abonos en req.facturas_url (${abonosReq.length}):`, abonosReq.map(a => ({ abono_id: a.abono_id, monto: a.monto, ref: a.referencia, fac: a.factura_num, odc_id: a.odc_id })));
    console.log(`  items en req marcados comprados/pagados/historial (${itemsConHist.length}):`, itemsConHist.slice(0, 2).map(it => ({
      desc: (it.descripcion || '').slice(0, 30),
      estado_item: it.estado_item,
      factura_num: it.factura_num,
      monto_real: it.monto_real,
      hist: (it.historial_compras || []).map(h => ({ tipo: h.tipo, doc_tipo: h.doc_tipo, doc_numero: h.doc_numero, cant: h.cant, pu: h.pu, metodo_pago: h.metodo_pago }))
    })));
  }
}

main().catch(console.error);

