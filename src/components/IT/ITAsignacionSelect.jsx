import React, { useState, useMemo } from 'react';
import { DEPARTAMENTOS_IT } from '../../constants/itConstants';

export default function ITAsignacionSelect({
  departamento,
  responsable,
  onChangeDepartamento,
  onChangeResponsable,
  directorio = { personas: [], gerencias: [] },
  responsablesInventario = [],
  labelDepartamento = 'Gerencia / Departamento',
  labelResponsable = 'Persona / Responsable',
}) {
  const [modoManual, setModoManual] = useState(false);

  const departamentosOpciones = useMemo(() => {
    const set = new Set(DEPARTAMENTOS_IT);
    (directorio.gerencias || []).forEach((g) => {
      if (g) set.add(String(g).toUpperCase().trim());
    });
    if (departamento && String(departamento).trim()) {
      set.add(String(departamento).toUpperCase().trim());
    }
    return Array.from(set).sort();
  }, [directorio.gerencias, departamento]);

  const personasFiltradas = useMemo(() => {
    const dptoNorm = String(departamento || '').toUpperCase().trim();
    const map = new Map();

    // 1. Personas de perfiles (SITC)
    (directorio.personas || []).forEach((p) => {
      const pDpto = String(p.departamento || '').toUpperCase();
      const pGer = String(p.gerencia || '').toUpperCase();
      const coincide =
        !dptoNorm ||
        dptoNorm === 'SIN ASIGNAR' ||
        pDpto.includes(dptoNorm) ||
        dptoNorm.includes(pDpto) ||
        pGer.includes(dptoNorm) ||
        dptoNorm.includes(pGer);
      if (coincide) {
        map.set(p.nombre, { nombre: p.nombre, origen: p.departamento });
      }
    });

    // 2. Responsables ya presentes en el inventario para ese departamento
    (responsablesInventario || []).forEach((r) => {
      if (!r?.nombre || r.nombre === 'SIN ASIGNAR') return;
      const rDpto = String(r.departamento || '').toUpperCase();
      const coincide =
        !dptoNorm ||
        dptoNorm === 'SIN ASIGNAR' ||
        rDpto.includes(dptoNorm) ||
        dptoNorm.includes(rDpto);
      if (coincide && !map.has(r.nombre)) {
        map.set(r.nombre, { nombre: r.nombre, origen: rDpto || 'Inventario' });
      }
    });

    // Si el filtro por departamento no devolvió coincidencias exactas, ofrecer todo el directorio
    if (map.size === 0 && (directorio.personas || []).length > 0) {
      directorio.personas.forEach((p) => {
        map.set(p.nombre, { nombre: p.nombre, origen: p.departamento });
      });
    }

    const list = Array.from(map.values()).sort((a, b) => a.nombre.localeCompare(b.nombre));
    if (responsable && responsable !== 'SIN ASIGNAR' && !map.has(responsable.toUpperCase())) {
      list.unshift({ nombre: responsable, origen: 'Actual' });
    }
    return list;
  }, [directorio.personas, responsablesInventario, departamento, responsable]);

  return (
    <>
      <div className="it-field">
        <label>{labelDepartamento}</label>
        <select
          className="it-select"
          value={(departamento || 'SIN ASIGNAR').toUpperCase()}
          onChange={(e) => onChangeDepartamento(e.target.value)}
        >
          {departamentosOpciones.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>
      </div>

      <div className="it-field">
        <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>{labelResponsable}</span>
          <button
            type="button"
            onClick={() => setModoManual((v) => !v)}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--it-primary)',
              fontSize: '0.67rem',
              fontWeight: 700,
              cursor: 'pointer',
              padding: 0,
            }}
          >
            {modoManual ? 'Ver lista' : '+ Escribir manual'}
          </button>
        </label>

        {modoManual ? (
          <input
            className="it-input"
            value={responsable || ''}
            onChange={(e) => onChangeResponsable(e.target.value.toUpperCase())}
            placeholder="Nombre completo del colaborador"
          />
        ) : (
          <select
            className="it-select"
            value={responsable || 'SIN ASIGNAR'}
            onChange={(e) => {
              if (e.target.value === '__MANUAL__') {
                setModoManual(true);
              } else {
                onChangeResponsable(e.target.value);
              }
            }}
          >
            <option value="SIN ASIGNAR">SIN ASIGNAR</option>
            {personasFiltradas.map((p) => (
              <option key={p.nombre} value={p.nombre}>
                {p.nombre} {p.origen ? `(${p.origen})` : ''}
              </option>
            ))}
            <option value="__MANUAL__">+ Escribir otro nombre manualmente...</option>
          </select>
        )}
      </div>
    </>
  );
}
