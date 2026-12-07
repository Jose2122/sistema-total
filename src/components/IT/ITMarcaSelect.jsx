import React, { useState, useMemo } from 'react';
import toast from 'react-hot-toast';
import { Plus, Check, X } from 'lucide-react';
import { MARCAS_POR_TABLA } from '../../constants/itConstants';

const STORAGE_KEY = 'sitc_it_marcas_custom';

function leerMarcasCustom() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function guardarMarcaCustom(tabla, marca) {
  try {
    const map = leerMarcasCustom();
    const prev = Array.isArray(map[tabla]) ? map[tabla] : [];
    if (!prev.includes(marca)) {
      map[tabla] = [...prev, marca];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    }
  } catch {
    // ignore storage errors
  }
}

export default function ITMarcaSelect({ tabla, value, onChange, marcasExistentes = [] }) {
  const [creando, setCreando] = useState(false);
  const [nuevaMarca, setNuevaMarca] = useState('');
  const [customVersion, setCustomVersion] = useState(0);

  const opciones = useMemo(() => {
    void customVersion;
    const base = MARCAS_POR_TABLA[tabla] || ['N/A'];
    const customMap = leerMarcasCustom();
    const custom = Array.isArray(customMap[tabla]) ? customMap[tabla] : [];
    const set = new Set();
    [...base, ...marcasExistentes, ...custom, value].forEach((m) => {
      if (m && String(m).trim()) set.add(String(m).trim().toUpperCase());
    });
    return Array.from(set).sort((a, b) => {
      if (a === 'N/A') return 1;
      if (b === 'N/A') return -1;
      return a.localeCompare(b);
    });
  }, [tabla, marcasExistentes, value, customVersion]);

  const confirmarNuevaMarca = () => {
    const clean = nuevaMarca.trim().toUpperCase();
    if (!clean) return;
    guardarMarcaCustom(tabla, clean);
    setCustomVersion((v) => v + 1);
    onChange(clean);
    setNuevaMarca('');
    setCreando(false);
    toast.success(`Marca "${clean}" registrada en el catálogo`);
  };

  if (creando) {
    return (
      <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
        <input
          className="it-input"
          style={{ flex: 1 }}
          value={nuevaMarca}
          onChange={(e) => setNuevaMarca(e.target.value)}
          placeholder="Escribe la nueva marca..."
          autoFocus
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              confirmarNuevaMarca();
            }
          }}
        />
        <button type="button" className="it-btn it-btn-teal it-btn-icon" onClick={confirmarNuevaMarca} title="Registrar marca">
          <Check size={14} />
        </button>
        <button type="button" className="it-btn it-btn-icon" onClick={() => { setCreando(false); setNuevaMarca(''); }} title="Cancelar">
          <X size={14} />
        </button>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', gap: 5 }}>
      <select
        className="it-select"
        style={{ flex: 1 }}
        value={(value || '').toUpperCase()}
        onChange={(e) => {
          if (e.target.value === '__NEW__') {
            setCreando(true);
          } else {
            onChange(e.target.value);
          }
        }}
      >
        <option value="">— Seleccionar marca —</option>
        {opciones.map((m) => (
          <option key={m} value={m}>{m}</option>
        ))}
        <option value="__NEW__">+ Crear nueva marca...</option>
      </select>
      <button
        type="button"
        className="it-btn it-btn-icon"
        onClick={() => setCreando(true)}
        title="Registrar nueva marca"
      >
        <Plus size={14} />
      </button>
    </div>
  );
}
