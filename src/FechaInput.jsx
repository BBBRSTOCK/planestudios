import { useState } from 'react';

// Campo de fecha en formato dd/mm/aaaa (el input type="date" depende del idioma del navegador).
// Recibe y entrega la fecha ISO (aaaa-mm-dd), o '' si está vacía o incompleta.

const aTexto = (iso) => {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
};

const aIso = (texto) => {
  const m = texto.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  const [, d, mes, y] = m;
  const f = new Date(Number(y), Number(mes) - 1, Number(d));
  if (f.getFullYear() !== Number(y) || f.getMonth() !== Number(mes) - 1 || f.getDate() !== Number(d)) return null;
  return `${y}-${mes}-${d}`;
};

const mascara = (crudo) => {
  const n = crudo.replace(/\D/g, '').slice(0, 8);
  if (n.length <= 2) return n;
  if (n.length <= 4) return `${n.slice(0, 2)}/${n.slice(2)}`;
  return `${n.slice(0, 2)}/${n.slice(2, 4)}/${n.slice(4)}`;
};

export default function FechaInput({ value, onChange, className }) {
  const [texto, setTexto] = useState(aTexto(value));
  const [previo, setPrevio] = useState(value);

  // Si el valor cambia desde afuera (otra materia, botón "Hoy"), se refleja en el texto.
  if (value !== previo) {
    setPrevio(value);
    if (aIso(texto) !== value) setTexto(aTexto(value));
  }

  const cambiar = (e) => {
    const t = mascara(e.target.value);
    setTexto(t);
    if (t === '') onChange('');
    else {
      const iso = aIso(t);
      if (iso) onChange(iso);
    }
  };

  const invalida = texto.length === 10 && !aIso(texto);

  return (
    <input
      className={className}
      inputMode="numeric"
      placeholder="dd/mm/aaaa"
      maxLength={10}
      value={texto}
      onChange={cambiar}
      style={invalida ? { borderColor: '#ff4444' } : undefined}
    />
  );
}
