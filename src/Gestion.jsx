import React, { Fragment, useMemo, useState } from 'react';
import { dificultadBase, DIFICULTAD_POR_DEFECTO } from './data/dificultad.js';
import { estadoVenc, textoCorto } from './vencimiento.js';

// Pantalla aparte con todas las materias del plan en una tabla: correlativas,
// créditos, cómo se aprueba y dificultad. Lo editable (evaluación y
// dificultad) se guarda en el navegador y pisa los datos base.

const leer = (clave) => {
  try { return JSON.parse(localStorage.getItem(clave) || '{}'); } catch { return {}; }
};

const COLORES_DIF = ['#2e7d4f', '#6fa83a', '#c9a227', '#d9731f', '#d23b3b'];
const ETIQUETAS_DIF = ['Muy baja', 'Baja', 'Media', 'Alta', 'Muy alta'];
const ESTADOS = {
  aprobada: { texto: 'Aprobada', color: '#10b981' },
  disponible: { texto: 'Para cursar', color: '#d38901' },
  bloqueada: { texto: 'Bloqueada', color: '#666' },
};

const csv = (celda) => `"${String(celda ?? '').replace(/"/g, '""')}"`;
const normalizar = (t) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export default function Gestion({ filas, ramas, aprobadas, creditos, electivasEnMapa, venc, onClose }) {
  const [evOv, setEvOv] = useState(() => leer('ev-v1'));
  const [difOv, setDifOv] = useState(() => leer('dif-v1'));
  const [busqueda, setBusqueda] = useState('');
  const [tipo, setTipo] = useState('');
  const [rama, setRama] = useState('');
  const [estado, setEstado] = useState('');
  const [orden, setOrden] = useState({ col: 'cuat', dir: 1 });

  const nombrePorId = useMemo(() => Object.fromEntries(filas.map(f => [f.id, f.nombre])), [filas]);

  const datos = useMemo(() => filas.map(f => {
    const ev = { p: 0, tp: 0, f: false, pro: false, lab: 0, ...(f.ev || {}), ...(evOv[f.id] || {}) };
    const dif = difOv[f.id] || dificultadBase[f.id] || DIFICULTAD_POR_DEFECTO;
    const ok = f.corr.every(c => aprobadas[c]) && (!f.reqCred || creditos >= f.reqCred);
    const est = aprobadas[f.id] ? 'aprobada' : ok ? 'disponible' : 'bloqueada';
    return {
      ...f, ev, dif, est,
      tieneEv: !!(f.ev || evOv[f.id]),
      editada: !!(evOv[f.id] || difOv[f.id]),
      vence: !aprobadas[f.id] ? estadoVenc(venc[f.id]) : null,
    };
  }), [filas, evOv, difOv, aprobadas, creditos, venc]);

  const visibles = useMemo(() => {
    const q = normalizar(busqueda.trim());
    const valor = {
      id: d => d.id, nombre: d => d.nombre, cuat: d => d.cuat ?? 99, cred: d => d.cred,
      p: d => d.ev.p, tp: d => d.ev.tp, lab: d => d.ev.lab, f: d => +d.ev.f, pro: d => +d.ev.pro,
      dc: d => d.dif[0], da: d => d.dif[1], est: d => d.est,
    }[orden.col];
    return datos
      .filter(d => (!q || normalizar(`${d.id} ${d.nombre}`).includes(q))
        && (!tipo || d.tipo === tipo) && (!rama || d.rama === rama) && (!estado || d.est === estado))
      .sort((a, b) => {
        // Siempre primero las de la carrera y después las electivas; el orden elegido rige dentro de cada grupo
        if (a.tipo !== b.tipo) return a.tipo === 'Obligatoria' ? -1 : 1;
        const x = valor(a), y = valor(b);
        const r = x < y ? -1 : x > y ? 1 : 0;
        return (r || a.id.localeCompare(b.id)) * orden.dir;
      });
  }, [datos, busqueda, tipo, rama, estado, orden]);

  // Resumen: lo que falta rendir (obligatorias + electivas que pusiste en el mapa)
  const resumen = useMemo(() => {
    const pendientes = datos.filter(d => d.est !== 'aprobada' && (d.tipo === 'Obligatoria' || electivasEnMapa[d.id]));
    return {
      aprobadas: datos.filter(d => d.est === 'aprobada').length,
      disponibles: datos.filter(d => d.est === 'disponible' && (d.tipo === 'Obligatoria' || electivasEnMapa[d.id])).length,
      pendientes: pendientes.length,
      parciales: pendientes.reduce((a, d) => a + d.ev.p, 0),
      tps: pendientes.reduce((a, d) => a + d.ev.tp, 0),
      labs: pendientes.reduce((a, d) => a + d.ev.lab, 0),
      finales: pendientes.filter(d => d.ev.f).length,
    };
  }, [datos, electivasEnMapa]);

  const ordenarPor = (col) => setOrden(o => o.col === col ? { col, dir: -o.dir } : { col, dir: 1 });
  const flecha = (col) => orden.col === col ? (orden.dir === 1 ? ' ▲' : ' ▼') : '';

  const guardar = (clave, valor, setter) => { localStorage.setItem(clave, JSON.stringify(valor)); setter(valor); };

  const editarEv = (d, campo, valor) =>
    guardar('ev-v1', { ...evOv, [d.id]: { ...(evOv[d.id] || {}), [campo]: valor } }, setEvOv);

  const editarDif = (d, indice, valor) => {
    const nueva = [...d.dif];
    nueva[indice] = valor;
    guardar('dif-v1', { ...difOv, [d.id]: nueva }, setDifOv);
  };

  const restaurar = (id) => {
    const { [id]: _a, ...ev } = evOv;
    const { [id]: _b, ...dif } = difOv;
    guardar('ev-v1', ev, setEvOv);
    guardar('dif-v1', dif, setDifOv);
  };

  const exportar = () => {
    const cab = ['Código', 'Materia', 'Tipo', 'Cuatrimestre', 'Créditos', 'Correlativas', 'Parciales', 'TP', 'Horas de laboratorio',
      'Final', 'Promocionable', 'Dif. contenidos', 'Dif. aprobar', 'Estado'];
    const lineas = visibles.map(d => [
      d.id, d.nombre, d.tipo, d.cuat ?? '', d.cred, d.corr.join(' '), d.ev.p, d.ev.tp, d.ev.lab,
      d.ev.f ? 'Sí' : 'No', d.ev.pro ? 'Sí' : 'No', d.dif[0], d.dif[1], ESTADOS[d.est].texto,
    ].map(csv).join(','));
    const blob = new Blob(['﻿' + [cab.map(csv).join(','), ...lineas].join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'plan-ingenieria-civil.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const Th = ({ col, children, centro }) => (
    <th className={centro ? 'c' : ''} onClick={() => ordenarPor(col)}>{children}{flecha(col)}</th>
  );

  const Dif = ({ d, i }) => (
    <select
      className="gs-dif" value={d.dif[i]} style={{ background: COLORES_DIF[d.dif[i] - 1] }}
      onChange={e => editarDif(d, i, Number(e.target.value))}
    >
      {ETIQUETAS_DIF.map((t, k) => <option key={k} value={k + 1}>{k + 1} · {t}</option>)}
    </select>
  );

  return (
    <div className="gs">
      <style>{`
        .gs { position: fixed; inset: 0; z-index: 2000; background: #0a0a0a; color: #fff; display: flex; flex-direction: column; font-family: 'Inter', sans-serif; }
        .gs-top { display: flex; align-items: center; gap: 10px; padding: 16px 26px; border-bottom: 1px solid #1c1c1c; flex-wrap: wrap; }
        .gs-top h1 { font-size: 18px; font-weight: 700; letter-spacing: -.2px; margin: 0; margin-right: auto; }
        .gs-btn { background: #1a1a1a; color: #ddd; border: 1px solid #333; padding: 9px 16px; border-radius: 8px; cursor: pointer; font-weight: 700; font-size: 13px; }
        .gs-btn:hover { background: #222; }
        .gs-btn.dorado { background: #fff; color: #000; border: none; }
        .gs-resumen { display: flex; gap: 10px; padding: 14px 26px 0; flex-wrap: wrap; }
        .gs-card { background: transparent; border: 1px solid #1c1c1c; border-radius: 10px; padding: 8px 16px; min-width: 96px; }
        .gs-card b { display: block; font-size: 20px; font-weight: 700; }
        .gs-card span { font-size: 11px; color: #777; text-transform: uppercase; letter-spacing: .5px; }
        .gs-filtros { display: flex; gap: 10px; padding: 14px 26px; flex-wrap: wrap; align-items: center; }
        .gs-filtros input, .gs-filtros select { background: #151515; color: #fff; border: 1px solid #333; border-radius: 8px; padding: 9px 12px; font-size: 13px; outline: none; }
        .gs-filtros input { width: 240px; }
        .gs-filtros input:focus, .gs-filtros select:focus { border-color: #d38901; }
                .gs-tabla { flex: 1; overflow: auto; padding: 0 26px 26px; }
        table.gs-t { border-collapse: collapse; width: 100%; font-size: 13px; }
        .gs-t th { position: sticky; top: 0; background: #0a0a0a; text-align: left; font-size: 11px; color: #888; text-transform: uppercase; letter-spacing: .5px; padding: 10px 8px; cursor: pointer; white-space: nowrap; border-bottom: 1px solid #2a2a2a; user-select: none; }
        .gs-t th:hover { color: #d38901; }
        .gs-t th.c, .gs-t td.c { text-align: center; }
        .gs-t td { padding: 8px; border-bottom: 1px solid #161616; vertical-align: middle; }
        .gs-t tr:hover td { background: #101010; }
        .gs-t tr.aprobada td { opacity: .45; }
        .gs-t tr.gs-sep td { padding: 22px 8px 8px; font-size: 11px; font-weight: 800; letter-spacing: 1.2px; text-transform: uppercase; color: #d38901; border-bottom: 1px solid #d38901; background: transparent !important; }
        @media (max-width: 760px) {
          .gs-top { padding: 12px 14px; gap: 8px; }
          .gs-top h1 { font-size: 16px; }
          .gs-btn { padding: 8px 12px; font-size: 12px; }
          .gs-resumen { flex-wrap: nowrap; overflow-x: auto; padding: 10px 14px 0; gap: 8px; }
          .gs-card { flex: 0 0 auto; min-width: 82px; padding: 6px 12px; }
          .gs-card b { font-size: 17px; }
          .gs-card span { font-size: 10px; white-space: nowrap; }
          .gs-filtros { padding: 10px 14px; gap: 8px; }
          .gs-filtros input, .gs-filtros select { font-size: 16px; }
          .gs-filtros input { width: 100%; }
          .gs-filtros select { flex: 1; min-width: 0; }
          .gs-tabla { padding: 0 14px 20px; }
        }
        .gs-cod { color: #888; font-variant-numeric: tabular-nums; white-space: nowrap; }
        .gs-nom { font-weight: 700; min-width: 200px; }
        .gs-sub { font-size: 11px; color: #666; font-weight: 400; }
        .gs-corr { display: flex; gap: 4px; flex-wrap: wrap; max-width: 220px; }
        .gs-chip { background: #1a1a1a; border: 1px solid #2a2a2a; border-radius: 5px; padding: 1px 6px; font-size: 11px; color: #aaa; font-variant-numeric: tabular-nums; }
        .gs-chip.ok { border-color: #10b981; color: #10b981; }
        .gs-num { width: 52px; background: #0f0f0f; color: #fff; border: 1px solid #2e2e2e; border-radius: 6px; padding: 5px; text-align: center; font-size: 13px; outline: none; }
        .gs-num:focus { border-color: #d38901; }
        .gs-sino { background: #0f0f0f; color: #555; border: 1px solid #2e2e2e; border-radius: 6px; padding: 5px 11px; font-size: 12px; font-weight: 800; cursor: pointer; }
        .gs-sino.on { background: #2e2e2e; color: #fff; border-color: #4a4a4a; }
        .gs-sino.verde.on { background: #064e3b; color: #10b981; border-color: #10b981; }
        .gs-dif { color: #fff; border: none; border-radius: 6px; padding: 5px 6px; font-size: 12px; font-weight: 700; cursor: pointer; outline: none; }
        .gs-dif option { background: #151515; }
        .gs-est { font-size: 11px; font-weight: 800; padding: 3px 9px; border-radius: 12px; border: 1px solid; white-space: nowrap; }
        .gs-sin { color: #444; }
        .gs-rest { background: none; border: none; color: #555; cursor: pointer; font-size: 14px; }
        .gs-rest:hover { color: #d38901; }
      `}</style>

      <div className="gs-top">
        <h1>Gestión</h1>
        <button className="gs-btn" onClick={exportar}>Exportar CSV</button>
        <button className="gs-btn dorado" onClick={onClose}>Volver al mapa</button>
      </div>

      <div className="gs-resumen">
        <div className="gs-card"><b>{resumen.aprobadas}</b><span>Aprobadas</span></div>
        <div className="gs-card"><b>{resumen.disponibles}</b><span>Disponibles</span></div>
        <div className="gs-card"><b>{resumen.pendientes}</b><span>Pendientes</span></div>
        <div className="gs-card"><b>{resumen.parciales}</b><span>Parciales</span></div>
        <div className="gs-card"><b>{resumen.tps}</b><span>TP</span></div>
        <div className="gs-card"><b>{resumen.labs}</b><span>Lab. (hs)</span></div>
        <div className="gs-card"><b>{resumen.finales}</b><span>Finales</span></div>
      </div>

      <div className="gs-filtros">
        <input placeholder="Buscar por nombre o código…" value={busqueda} onChange={e => setBusqueda(e.target.value)} />
        <select value={tipo} onChange={e => setTipo(e.target.value)}>
          <option value="">Obligatorias y electivas</option>
          <option value="Obligatoria">Obligatorias</option>
          <option value="Electiva">Electivas</option>
        </select>
        <select value={rama} onChange={e => setRama(e.target.value)}>
          <option value="">Todas las ramas</option>
          {Object.entries(ramas).filter(([, r]) => !r.oculta).map(([k, r]) => <option key={k} value={k}>{r.nombre}</option>)}
        </select>
        <select value={estado} onChange={e => setEstado(e.target.value)}>
          <option value="">Todos los estados</option>
          {Object.entries(ESTADOS).map(([k, e]) => <option key={k} value={k}>{e.texto}</option>)}
        </select>
        <span style={{ color: '#666', fontSize: 12 }}>{visibles.length} de {datos.length}</span>
      </div>

      <div className="gs-tabla">
        <table className="gs-t">
          <thead>
            <tr>
              <Th col="id">Código</Th>
              <Th col="nombre">Materia</Th>
              <Th col="cuat" centro>Cuat.</Th>
              <Th col="cred" centro>Créd.</Th>
              <th>Correlativas</th>
              <Th col="p" centro>Parciales</Th>
              <Th col="tp" centro>TP</Th>
              <Th col="lab" centro>Lab. (hs)</Th>
              <Th col="f" centro>Final</Th>
              <Th col="pro" centro>Promoc.</Th>
              <Th col="dc" centro>Dif. contenidos</Th>
              <Th col="da" centro>Dif. aprobar</Th>
              <Th col="est" centro>Estado</Th>
              <th className="c">Vence</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {visibles.map((d, i) => (
              <Fragment key={d.id}>
              {(i === 0 || visibles[i - 1].tipo !== d.tipo) && (
                <tr className="gs-sep"><td colSpan={15}>{d.tipo === 'Obligatoria' ? 'Materias de la carrera' : 'Electivas'}</td></tr>
              )}
              <tr className={d.est === 'aprobada' ? 'aprobada' : ''}>
                <td className="gs-cod">{d.id}</td>
                <td className="gs-nom">
                  {d.nombre}
                  <div className="gs-sub">
                    {ramas[d.rama]?.nombre}{d.categoria ? ` · ${d.categoria}` : ''}
                    {d.reqCred ? ` · requiere ${d.reqCred} créditos` : ''}
                    {electivasEnMapa[d.id] ? ' · ★ en tu mapa' : ''}
                    
                  </div>
                </td>
                <td className="c">{d.cuat ? `C${d.cuat}` : '—'}</td>
                <td className="c">{d.cred}</td>
                <td>
                  <div className="gs-corr">
                    {d.corr.length === 0 && <span className="gs-sin">—</span>}
                    {d.corr.map(c => (
                      <span key={c} className={`gs-chip ${aprobadas[c] ? 'ok' : ''}`} title={nombrePorId[c] || c}>{c}</span>
                    ))}
                  </div>
                </td>
                <td className="c">
                  <input className="gs-num" type="number" min="0" max="20" value={d.ev.p}
                    onChange={e => editarEv(d, 'p', Math.max(0, Number(e.target.value) || 0))} />
                </td>
                <td className="c">
                  <input className="gs-num" type="number" min="0" max="50" value={d.ev.tp}
                    onChange={e => editarEv(d, 'tp', Math.max(0, Number(e.target.value) || 0))} />
                </td>
                <td className="c">
                  <input className="gs-num" type="number" min="0" max="200" value={d.ev.lab}
                    onChange={e => editarEv(d, 'lab', Math.max(0, Number(e.target.value) || 0))} />
                </td>
                <td className="c">
                  <button className={`gs-sino ${d.ev.f ? 'on' : ''}`} onClick={() => editarEv(d, 'f', !d.ev.f)}>{d.ev.f ? 'Sí' : 'No'}</button>
                </td>
                <td className="c">
                  <button className={`gs-sino verde ${d.ev.pro ? 'on' : ''}`} onClick={() => editarEv(d, 'pro', !d.ev.pro)}>{d.ev.pro ? 'Sí' : 'No'}</button>
                </td>
                <td className="c"><Dif d={d} i={0} /></td>
                <td className="c"><Dif d={d} i={1} /></td>
                <td className="c">
                  <span className="gs-est" style={{ color: ESTADOS[d.est].color, borderColor: ESTADOS[d.est].color }}>
                    {ESTADOS[d.est].texto}
                  </span>
                </td>
                <td className="c">
                  {d.vence
                    ? <span style={{ color: d.vence.color, fontWeight: 700 }}>⏳ {textoCorto(d.vence)} · {d.vence.llamados}/3</span>
                    : <span className="gs-sin">—</span>}
                </td>
                <td>{d.editada && <button className="gs-rest" title="Restaurar valores originales" onClick={() => restaurar(d.id)}>↺</button>}</td>
              </tr>
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
