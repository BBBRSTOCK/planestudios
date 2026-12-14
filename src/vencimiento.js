// Una cursada aprobada vale un año y da 3 llamados de final.
// Pasado el año, o agotados los 3 llamados, hay que recursar.

export const MAX_LLAMADOS = 3;
const MS_DIA = 86400000;

export const venceEl = (fecha) => {
  const d = new Date(`${fecha}T00:00:00`);
  d.setFullYear(d.getFullYear() + 1);
  return d;
};

export const diasRestantes = (fecha, hoy = new Date()) =>
  Math.ceil((venceEl(fecha) - hoy) / MS_DIA);

// Estado resumido de una cursada: días que quedan, llamados usados y semáforo.
export const estadoVenc = (reg, hoy = new Date()) => {
  if (!reg?.fecha) return null;
  const llamados = reg.llamados || 0;
  const dias = diasRestantes(reg.fecha, hoy);
  const agotada = dias < 0 || llamados >= MAX_LLAMADOS;
  const color = agotada ? '#ff4444' : dias <= 60 ? '#ff944d' : dias <= 150 ? '#FFD600' : '#33cc33';
  return { dias, llamados, agotada, color };
};

export const textoCorto = (e) => {
  if (e.agotada) return e.dias < 0 ? 'vencida' : 'sin llamados';
  return e.dias <= 60 ? `${e.dias} d` : `${Math.round(e.dias / 30)} meses`;
};

export const fechaCorta = (d) =>
  [d.getDate(), d.getMonth() + 1].map(n => String(n).padStart(2, '0')).join('/') + '/' + d.getFullYear();

// Porcentaje del año de vigencia que ya pasó (0-100).
export const pctUsado = (dias) => Math.min(100, Math.max(0, Math.round((1 - dias / 365) * 100)));

// Las cursadas solo se aprueban a fin de cuatrimestre: junio o noviembre.
export const MESES_CURSADA = [6, 11];
export const mesValido = (iso) => !iso || MESES_CURSADA.includes(Number(iso.split('-')[1]));

// Últimos cierres de cursada (30/06 y 30/11) que ya pasaron, del más reciente al más viejo.
export const cierresRecientes = (hoy = new Date(), cantidad = 4) => {
  const lista = [];
  for (let y = hoy.getFullYear(); lista.length < cantidad && y > hoy.getFullYear() - 4; y--) {
    [[11, 30, 'Nov'], [6, 30, 'Jun']].forEach(([m, d, t]) => {
      if (new Date(y, m - 1, d) <= hoy && lista.length < cantidad) lista.push({ iso: `${y}-${String(m).padStart(2, '0')}-${d}`, texto: `${t} ${y}` });
    });
  }
  return lista;
};
