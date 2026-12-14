import { useState } from 'react';

// Fecha en tres campos normales (día / mes / año). Cada uno se edita solo y no se
// borra al tocar los otros. Recibe y entrega la fecha ISO (aaaa-mm-dd), o '' si
// falta algún campo o la fecha no existe.

const partes = (iso) => {
  if (!iso) return { d: '', m: '', y: '' };
  const [y, m, d] = iso.split('-');
  return { d, m, y };
};

const aIso = ({ d, m, y }) => {
  if (d.length < 1 || m.length < 1 || y.length !== 4) return '';
  const D = Number(d), M = Number(m), Y = Number(y);
  const f = new Date(Y, M - 1, D);
  if (f.getFullYear() !== Y || f.getMonth() !== M - 1 || f.getDate() !== D) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${Y}-${p(M)}-${p(D)}`;
};

export default function FechaInput({ value, onChange }) {
  const [txt, setTxt] = useState(partes(value));
  const [previo, setPrevio] = useState(value);

  // Cambio desde afuera (botones rápidos): se refleja; los borrados propios no pisan lo escrito.
  if (value !== previo) {
    setPrevio(value);
    if (value && aIso(txt) !== value) setTxt(partes(value));
  }

  const editar = (campo, largo) => (e) => {
    const limpio = e.target.value.replace(/\D/g, '').slice(0, largo);
    const nuevo = { ...txt, [campo]: limpio };
    setTxt(nuevo);
    const iso = aIso(nuevo);
    if (iso !== value) { setPrevio(iso); onChange(iso); }
  };

  const completo = txt.d && txt.m && txt.y.length === 4;
  const invalida = completo && !aIso(txt);

  const campo = (clave, largo, ph, ancho) => (
    <input
      className={`fecha-campo ${invalida ? 'mala' : ''}`} style={{ width: ancho }}
      inputMode="numeric" placeholder={ph} maxLength={largo}
      value={txt[clave]} onChange={editar(clave, largo)}
    />
  );

  return (
    <div className="fecha-tres">
      {campo('d', 2, 'dd', 54)}
      <span>/</span>
      {campo('m', 2, 'mm', 54)}
      <span>/</span>
      {campo('y', 4, 'aaaa', 78)}
    </div>
  );
}
