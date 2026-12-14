import { useState } from 'react';

// La cursada se aprueba en julio o diciembre y se toma el día 1 de ese mes.
// Se elige el mes (Jul / Dic) y se escribe solo el año. Entrega la fecha ISO
// (aaaa-07-01 o aaaa-12-01), o '' si falta algo.

const MESES = [{ m: '07', texto: 'Jul' }, { m: '12', texto: 'Dic' }];

const partes = (iso) => {
  if (!iso) return { m: '', y: '' };
  const [y, m] = iso.split('-');
  return { m, y };
};

const aIso = ({ m, y }) => (m && y.length === 4 ? `${y}-${m}-01` : '');

export default function FechaInput({ value, onChange }) {
  const [sel, setSel] = useState(partes(value));
  const [previo, setPrevio] = useState(value);

  // Cambio desde afuera: se refleja; los borrados propios no pisan lo escrito.
  if (value !== previo) {
    setPrevio(value);
    if (value && aIso(sel) !== value) setSel(partes(value));
  }

  const actualizar = (nuevo) => {
    setSel(nuevo);
    const iso = aIso(nuevo);
    if (iso !== value) { setPrevio(iso); onChange(iso); }
  };

  return (
    <div className="fecha-cursada">
      <div className="fecha-meses">
        {MESES.map(({ m, texto }) => (
          <button key={m} type="button" className={`chip ${sel.m === m ? 'on' : ''}`}
            onClick={() => actualizar({ ...sel, m })}>{texto}</button>
        ))}
      </div>
      <input
        className="fecha-campo" style={{ width: 84 }} inputMode="numeric" placeholder="año" maxLength={4}
        value={sel.y} onChange={e => actualizar({ ...sel, y: e.target.value.replace(/\D/g, '').slice(0, 4) })}
      />
    </div>
  );
}
