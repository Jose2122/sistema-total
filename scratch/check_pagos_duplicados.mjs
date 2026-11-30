import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

let env = {};
const envFile = '.env';
fs.readFileSync(envFile, 'utf-8').split('\n').forEach(line => {
  const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
  if (match) env[match[1]] = (match[2] || '').trim().replace(/^['"]|['"]$/g, '');
});

const supabase = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);

async function main() {

  const { data: odcs } = await supabase
    .from('ordenes_compra')
    .select('id, numero_odc, requisicion_id, requisicion_correlativo, proveedor_nombre, total_general, total, estatus_pago, status_pago, detalles_pago, datos_pago, tipo_pago')
    .order('id', { ascending: false })
    .limit(100);

  console.log(`Total ODCs recientes consultadas: ${odcs?.length || 0}`);

  const odcsConPago = (odcs || []).filter(o => {
    const dp = Array.isArray(o.detalles_pago) ? o.detalles_pago : [];
    const st = (o.estatus_pago || o.status_pago || '').toUpperCase();
    return dp.length > 0 || st === 'PAGADO' || st === 'PAGADO PARCIAL';
  });
  console.log(`ODCs con pagos/abonos o estatus PAGADO: ${odcsConPago.length}`);

  const reqIds = [...new Set(odcsConPago.map(o => o.requisicion_id).filter(Boolean))];
  console.log(`Requisiciones vinculadas a esas ODCs: ${reqIds.length}`);

  if (reqIds.length > 0) {
    const { data: reqs } = await supabase
      .from('requisiciones')
      .select('id, correlativo_req, items, facturas_url, status_compra')
      .in('id', reqIds);

    let overlapCount = 0;
    let abonosEnFacturasUrlCount = 0;
    let itemsConOdcEnHistorial = 0;
    let itemsConFacturaYEstadoComprado = 0;

    (reqs || []).forEach(r => {
      const odcsDeReq = odcsConPago.filter(o => String(o.requisicion_id) === String(r.id));
      const fUrls = Array.isArray(r.facturas_url) ? r.facturas_url : [];
      const abonosEnReq = fUrls.filter(d => d && (d.tipo === 'abono' || String(d.url || '').toLowerCase().includes('abono_')));
      if (abonosEnReq.length > 0) abonosEnFacturasUrlCount++;

      const items = Array.isArray(r.items) ? r.items : [];
      const itemsComprados = items.filter(it => {
        const hist = Array.isArray(it.historial_compras) ? it.historial_compras : [];
        return it.estado_item === 'comprado' || it.estado_item === 'pagado' || hist.some(h => h && h.tipo !== 'JUSTIFICACION' && h.tipo !== 'ANULACION');
      });

      const tieneOdcHist = items.some(it => (it.historial_compras || []).some(h => h.tipo === 'ODC' || h.doc_tipo === 'ODC'));
      const tieneFacHist = items.some(it => it.factura_num || (it.historial_compras || []).some(h => h.doc_tipo === 'FAC' || (h.doc_numero && !String(h.doc_numero).startsWith('ODC'))));

      if (tieneOdcHist) itemsConOdcEnHistorial++;
      if (tieneFacHist) itemsConFacturaYEstadoComprado++;

      if (itemsComprados.length > 0 || abonosEnReq.length > 0) {
        overlapCount++;
        if (overlapCount <= 5) {
          console.log(`\n--- EJEMPLO SOLAPAMIENTO #${overlapCount}: REQ ${r.correlativo_req} (id: ${r.id}) ---`);
          console.log('ODCs pagadas:', odcsDeReq.map(o => ({ id: o.id, numero_odc: o.numero_odc, total: o.total_general ?? o.total, estatus: o.estatus_pago || o.status_pago, detalles_pago_len: (o.detalles_pago || []).length })));
          console.log('Abonos en req.facturas_url:', abonosEnReq.map(a => ({ abono_id: a.abono_id, factura_num: a.factura_num, numero_odc: a.numero_odc, monto: a.monto, odc_id: a.odc_id })));
          console.log('Items comprados/ODC:', itemsComprados.slice(0, 3).map(it => ({
            desc: (it.descripcion || '').slice(0, 35),
            estado_item: it.estado_item,
            factura_num: it.factura_num,
            monto_real: it.monto_real,
            hist: (it.historial_compras || []).map(h => ({ tipo: h.tipo, doc_tipo: h.doc_tipo, doc_numero: h.doc_numero, cant: h.cant, pu: h.pu, metodo_pago: h.metodo_pago }))
          })));
        }
      }
    });

    console.log('\n=== RESUMEN DE SOLAPAMIENTO ===');
    console.log(`Requisiciones con ODC pagada + items comprados/abonos: ${overlapCount} / ${reqs?.length}`);
    console.log(`Con abonos también en req.facturas_url: ${abonosEnFacturasUrlCount}`);
    console.log(`Con ODC en item.historial_compras: ${itemsConOdcEnHistorial}`);
    console.log(`Con Factura/estado_item comprado también en item: ${itemsConFacturaYEstadoComprado}`);
  }
}

main().catch(console.error);
