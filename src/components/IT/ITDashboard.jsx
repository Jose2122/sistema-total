import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
} from 'recharts';
import {
  Laptop,
  Building2,
  MapPin,
  FileWarning,
  Monitor,
  Wifi,
  Zap,
  Camera,
  Smartphone,
  ShieldAlert,
  ArrowRight,
  CheckCircle2,
  Clock,
  AlertTriangle,
} from 'lucide-react';
import { formatearFecha } from '../../constants/itConstants';

const COLORS_FAB = ['#2563EB', '#0F766E', '#6366F1', '#F59E0B', '#64748B', '#EC4899'];
const COLORS_SEMAFORO = {
  'Sin Mtto.': '#EA580C',
  Vencido: '#EF4444',
  'Próximo <=30d': '#F59E0B',
  Vigente: '#10B981',
};

export default function ITDashboard({ data, semaforo, alertas, theme, estadoMtto = 'activo', onIrInventario, onIrMantenimiento }) {
  const mttoBloqueado = estadoMtto === 'beta' || estadoMtto === 'no_disponible';
  const esMttoBeta = estadoMtto === 'beta';

  const renderBloqueoMtto = () => (
    <div style={{ padding: '44px 16px', textAlign: 'center' }}>
      <div
        style={{
          display: 'inline-block',
          fontSize: '0.68rem',
          fontWeight: 700,
          textTransform: 'uppercase',
          letterSpacing: '0.04em',
          color: esMttoBeta ? '#b45309' : '#64748b',
          marginBottom: 6,
        }}
      >
        {esMttoBeta ? 'Fase Beta' : 'No disponible'}
      </div>
      <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--it-text)' }}>
        {esMttoBeta ? 'Se está trabajando' : 'Esta sección no está disponible por el momento.'}
      </div>
    </div>
  );
  const isDark = theme === 'dark';
  const gridStroke = isDark ? 'rgba(148,163,184,0.12)' : '#e2e8f0';
  const axisTick = isDark ? '#94a3b8' : '#64748b';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0f172a' : '#ffffff',
    border: isDark ? '1px solid rgba(148,163,184,0.2)' : '1px solid #e2e8f0',
    borderRadius: '10px',
    color: isDark ? '#f1f5f9' : '#0f172a',
    fontSize: '12px',
  };

  const kpis = useMemo(() => {
    const equipos = data.equipos || [];
    const mcbo = equipos.filter((e) => e.sucursal === 'MCBO').length;
    const cb = equipos.filter((e) => e.sucursal === 'CAMPO BOSCAN').length;
    const pcs = equipos.filter((e) => e.tipo === 'PC').length;
    const laptops = equipos.filter((e) => e.tipo === 'LAPTOP').length;
    const actasPend = equipos.filter((e) => e.acta_entrega === 'PENDIENTE').length;
    const monImp = (data.monitores?.length || 0) + (data.impresoras?.length || 0);
    const redCount = data.redInfra?.length || 0;
    const upsCount = data.energiaUps?.length || 0;
    const camCount = data.camaras?.length || 0;
    const accCount = data.accesorios?.length || 0;
    const stockBajo = (data.stockConsumibles || []).filter(
      (s) => Number(s.stock_mcbo || 0) + Number(s.stock_campo_boscan || 0) <= Number(s.stock_minimo || 0)
    ).length;
    return { total: equipos.length, mcbo, cb, pcs, laptops, actasPend, monImp, redCount, upsCount, camCount, accCount, stockBajo };
  }, [data]);

  // Distribución por Departamento y Sede (barras apiladas)
  const deptData = useMemo(() => {
    const map = {};
    (data.equipos || []).forEach((e) => {
      const dept = (e.departamento || 'SIN ASIGNAR').trim();
      if (!map[dept]) map[dept] = { departamento: dept, MCBO: 0, 'Campo Boscán': 0, total: 0 };
      if (e.sucursal === 'CAMPO BOSCAN') map[dept]['Campo Boscán'] += 1;
      else map[dept].MCBO += 1;
      map[dept].total += 1;
    });
    return Object.values(map)
      .sort((a, b) => b.total - a.total)
      .map((d) => ({
        ...d,
        corto: d.departamento.length > 18 ? `${d.departamento.slice(0, 16)}…` : d.departamento,
      }));
  }, [data.equipos]);

  // Participación por Fabricante
  const fabricanteData = useMemo(() => {
    const map = {};
    (data.equipos || []).forEach((e) => {
      const fab = (e.marca || 'N/A').toUpperCase().trim();
      map[fab] = (map[fab] || 0) + 1;
    });
    return Object.entries(map)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [data.equipos]);

  // Semáforo consolidado
  const semaforoChart = useMemo(
    () => [
      { name: 'Sin Mtto.', value: alertas.sinMtto || 0 },
      { name: 'Vencido', value: alertas.vencidos || 0 },
      { name: 'Próximo <=30d', value: alertas.proximos || 0 },
      { name: 'Vigente', value: alertas.vigentes || 0 },
    ],
    [alertas]
  );

  const urgentes = useMemo(() => {
    return [...(semaforo || [])]
      .filter(
        (s) =>
          s.semaforo.estado === 'SIN_MTTO' ||
          s.semaforo.estado === 'VENCIDO' ||
          s.semaforo.estado === 'PROXIMO'
      )
      .sort((a, b) => (a.semaforo.diasRestantes ?? 999) - (b.semaforo.diasRestantes ?? 999))
      .slice(0, 6);
  }, [semaforo]);

  const cards = [
    {
      label: 'Equipos de Cómputo',
      value: kpis.total,
      sub: `${kpis.pcs} PCs • ${kpis.laptops} Laptops`,
      icon: Laptop,
      bg: 'var(--it-primary-soft)',
      color: 'var(--it-primary)',
      onClick: () => onIrInventario(null),
    },
    {
      label: 'Activos en MCBO',
      value: kpis.mcbo,
      sub: 'Mtto. preventivo c/180 días',
      icon: Building2,
      bg: 'var(--it-teal-soft)',
      color: 'var(--it-teal)',
      onClick: () => onIrInventario({ sucursal: 'MCBO' }),
    },
    {
      label: 'Activos Campo Boscán',
      value: kpis.cb,
      sub: 'Mtto. preventivo c/120 días',
      icon: MapPin,
      bg: 'rgba(99, 102, 241, 0.14)',
      color: '#6366f1',
      onClick: () => onIrInventario({ sucursal: 'CAMPO BOSCAN' }),
    },
    {
      label: 'Actas Pendientes',
      value: kpis.actasPend,
      sub: 'Custodias por firmar',
      icon: FileWarning,
      bg: 'var(--it-warning-soft)',
      color: 'var(--it-warning)',
      onClick: () => onIrInventario({ acta: 'PENDIENTE' }),
    },
    {
      label: 'Monitores / Impresoras',
      value: kpis.monImp,
      sub: `${data.monitores?.length || 0} Mon. • ${data.impresoras?.length || 0} Imp.`,
      icon: Monitor,
      bg: 'var(--it-success-soft)',
      color: 'var(--it-success)',
      onClick: () => onIrInventario({ tab: 'monitores' }),
    },
    {
      label: 'Infraestructura Red',
      value: kpis.redCount,
      sub: 'Routers, Switches, Starlink',
      icon: Wifi,
      bg: 'var(--it-primary-soft)',
      color: 'var(--it-primary)',
      onClick: () => onIrInventario({ tab: 'red_infraestructura' }),
    },
    {
      label: 'Energía y UPS',
      value: kpis.upsCount,
      sub: 'Respaldo eléctrico y Mini UPS',
      icon: Zap,
      bg: 'var(--it-warning-soft)',
      color: 'var(--it-warning)',
      onClick: () => onIrInventario({ tab: 'energia_ups' }),
    },
    {
      label: 'Seguridad / CCTV',
      value: kpis.camCount,
      sub: 'Cámaras, Biométricos y NVR',
      icon: Camera,
      bg: 'var(--it-teal-soft)',
      color: 'var(--it-teal)',
      onClick: () => onIrInventario({ tab: 'camaras_cctv' }),
    },
    {
      label: 'Movilidad / Accesorios',
      value: kpis.accCount,
      sub: kpis.stockBajo > 0 ? `${kpis.stockBajo} cables en stock bajo` : `${data.inactivos?.length || 0} en Taller / Bajas`,
      icon: Smartphone,
      bg: 'rgba(99, 102, 241, 0.14)',
      color: '#6366f1',
      onClick: () => onIrInventario({ tab: 'accesorios_movilidad' }),
    },
  ];

  return (
    <div>
      {/* KPI CARDS */}
      <div className="it-kpi-grid">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div
              key={c.label}
              className="it-kpi-card"
              onClick={c.onClick}
              style={{ cursor: 'pointer' }}
            >
              <div className="it-kpi-top">
                <span className="it-kpi-label">{c.label}</span>
                <div className="it-kpi-icon" style={{ background: c.bg, color: c.color }}>
                  <Icon size={17} />
                </div>
              </div>
              <div className="it-kpi-value">{c.value}</div>
              <div className="it-kpi-sub">{c.sub}</div>
            </div>
          );
        })}
      </div>

      {/* GRÁFICOS PRINCIPALES */}
      <div className="it-charts-grid">
        {/* Barras Apiladas: Departamento y Sede */}
        <div className="it-panel">
          <div className="it-panel-header">
            <div>
              <h3 className="it-panel-title">Distribución por Departamento y Sede</h3>
              <p className="it-panel-sub">Equipos de cómputo asignados en Maracaibo y Campo Boscán</p>
            </div>
          </div>
          {mttoBloqueado ? (
            renderBloqueoMtto()
          ) : (
            <div style={{ width: '100%', height: 290 }}>
              <ResponsiveContainer>
                <BarChart data={deptData} margin={{ top: 8, right: 12, left: -14, bottom: 38 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis
                    dataKey="corto"
                    tick={{ fill: axisTick, fontSize: 10 }}
                    angle={-25}
                    textAnchor="end"
                    interval={0}
                  />
                  <YAxis tick={{ fill: axisTick, fontSize: 11 }} allowDecimals={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '6px' }} />
                  <Bar dataKey="MCBO" stackId="a" fill="#1D4ED8" radius={[0, 0, 4, 4]} />
                  <Bar dataKey="Campo Boscán" stackId="a" fill="#0F766E" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Semáforo Consolidado de Mantenimiento */}
        <div className="it-panel">
          <div className="it-panel-header">
            <div>
              <h3 className="it-panel-title">
                <ShieldAlert size={16} style={{ color: 'var(--it-primary)' }} />
                Semáforo Consolidado de Mtto.
              </h3>
              <p className="it-panel-sub">Suma de Cómputo, Monitores, Impresoras, Red, UPS y CCTV</p>
            </div>
            {!mttoBloqueado && (
              <button type="button" className="it-btn it-btn-sm" onClick={onIrMantenimiento}>
                Agenda <ArrowRight size={13} />
              </button>
            )}
          </div>

          {mttoBloqueado ? (
            <div style={{ padding: '44px 16px', textAlign: 'center' }}>
              <div
                style={{
                  display: 'inline-block',
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                  color: esMttoBeta ? '#b45309' : '#64748b',
                  marginBottom: 6,
                }}
              >
                {esMttoBeta ? 'Fase Beta' : 'No disponible'}
              </div>
              <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--it-text)' }}>
                {esMttoBeta ? 'Se está trabajando' : 'Esta sección no está disponible por el momento.'}
              </div>
            </div>
          ) : (
            <>
              <div style={{ width: '100%', height: 185 }}>
                <ResponsiveContainer>
                  <PieChart>
                    <Pie
                      data={semaforoChart}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={78}
                      paddingAngle={3}
                    >
                      {semaforoChart.map((entry) => (
                        <Cell key={entry.name} fill={COLORS_SEMAFORO[entry.name]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, marginTop: 8 }}>
                <div style={{ textAlign: 'center', padding: '8px 4px', borderRadius: 10, background: 'rgba(234, 88, 12, 0.14)' }}>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#EA580C' }}>{alertas.sinMtto || 0}</div>
                  <div style={{ fontSize: '0.64rem', fontWeight: 700, color: '#EA580C', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
                    <AlertTriangle size={10} /> Sin Mtto.
                  </div>
                </div>
                <div style={{ textAlign: 'center', padding: '8px 4px', borderRadius: 10, background: 'var(--it-danger-soft)' }}>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--it-danger)' }}>{alertas.vencidos}</div>
                  <div style={{ fontSize: '0.64rem', fontWeight: 700, color: 'var(--it-danger)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
                    <AlertTriangle size={10} /> Vencido
                  </div>
                </div>
                <div style={{ textAlign: 'center', padding: '8px 4px', borderRadius: 10, background: 'var(--it-warning-soft)' }}>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--it-warning)' }}>{alertas.proximos}</div>
                  <div style={{ fontSize: '0.64rem', fontWeight: 700, color: 'var(--it-warning)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
                    <Clock size={10} /> ≤ 30d
                  </div>
                </div>
                <div style={{ textAlign: 'center', padding: '8px 4px', borderRadius: 10, background: 'var(--it-success-soft)' }}>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--it-success)' }}>{alertas.vigentes}</div>
                  <div style={{ fontSize: '0.64rem', fontWeight: 700, color: 'var(--it-success)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
                    <CheckCircle2 size={10} /> Vigente
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* FILA INFERIOR: FABRICANTES + ALERTAS URGENTES */}
      <div className="it-charts-grid">
        {/* Participación por Fabricante */}
        <div className="it-panel">
          <div className="it-panel-header">
            <div>
              <h3 className="it-panel-title">Parque Tecnológico por Fabricante</h3>
              <p className="it-panel-sub">Participación de marcas en equipos de cómputo</p>
            </div>
          </div>
          {mttoBloqueado ? (
            renderBloqueoMtto()
          ) : (
            <div style={{ width: '100%', height: 220 }}>
              <ResponsiveContainer>
                <BarChart data={fabricanteData} layout="vertical" margin={{ top: 4, right: 20, left: 10, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
                  <XAxis type="number" tick={{ fill: axisTick, fontSize: 11 }} allowDecimals={false} />
                  <YAxis type="category" dataKey="name" tick={{ fill: axisTick, fontSize: 11 }} width={95} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="value" name="Equipos" radius={[0, 6, 6, 0]}>
                    {fabricanteData.map((entry, idx) => (
                      <Cell key={entry.name} fill={COLORS_FAB[idx % COLORS_FAB.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Próximos Mantenimientos / Urgentes */}
        <div className="it-panel">
          <div className="it-panel-header">
            <div>
              <h3 className="it-panel-title">Atención Prioritaria de Mantenimiento</h3>
              <p className="it-panel-sub">Activos sin mantenimiento registrado, vencidos o próximos (≤ 30 días)</p>
            </div>
            {!mttoBloqueado && (
              <button type="button" className="it-btn it-btn-sm" onClick={onIrMantenimiento}>
                Ver todos
              </button>
            )}
          </div>

          {mttoBloqueado ? (
            <div style={{ padding: '44px 16px', textAlign: 'center' }}>
              <div
                style={{
                  display: 'inline-block',
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                  color: esMttoBeta ? '#b45309' : '#64748b',
                  marginBottom: 6,
                }}
              >
                {esMttoBeta ? 'Fase Beta' : 'No disponible'}
              </div>
              <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--it-text)' }}>
                {esMttoBeta ? 'Se está trabajando' : 'Esta sección no está disponible por el momento.'}
              </div>
            </div>
          ) : urgentes.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '36px 12px', color: 'var(--it-text-subtle)' }}>
              <CheckCircle2 size={32} style={{ color: 'var(--it-success)', margin: '0 auto 8px' }} />
              <div style={{ fontWeight: 700, fontSize: '0.84rem', color: 'var(--it-text)' }}>
                Todos los mantenimientos están al día
              </div>
              <div style={{ fontSize: '0.74rem', marginTop: 3 }}>
                No hay activos vencidos ni próximos en los siguientes 30 días.
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {urgentes.map((item) => (
                <div
                  key={`${item.tabla}-${item.id}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '9px 12px',
                    borderRadius: 10,
                    background: 'var(--it-surface-2)',
                    border: '1px solid var(--it-border)',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                      <span className="it-code-chip">{item.codigo}</span>
                      <span style={{ fontSize: '0.78rem', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {item.responsable || 'SIN ASIGNAR'}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.7rem', color: 'var(--it-text-subtle)', marginTop: 2 }}>
                      {item.categoria} • {item.sucursal} •{' '}
                      {item.semaforo.estado === 'SIN_MTTO'
                        ? 'Sin mantenimiento registrado'
                        : `Próx: ${formatearFecha(item.proximo_mtto)}`}
                    </div>
                  </div>
                  <span className={`it-badge ${item.semaforo.tone}`}>{item.semaforo.label}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
