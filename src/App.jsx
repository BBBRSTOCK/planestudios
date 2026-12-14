import React, { useState, useCallback, useEffect, useMemo } from 'react';
import ReactFlow, { 
  applyNodeChanges, 
  Background, 
  Controls, 
  MarkerType, 
  ReactFlowProvider,
  Position,
  useReactFlow
} from 'reactflow';
import 'reactflow/dist/style.css';
import {
  listaMaterias, correlativasBase, TOTAL_CREDITOS_CARRERA,
  electivasCatalogo, categoriasElectivas, electivaPorId, CREDITOS_ELECTIVAS_REQ,
  catalogoCompleto,
} from './data/plan.js';
import Gestion from './Gestion.jsx';
import { dificultadBase, DIFICULTAD_POR_DEFECTO } from './data/dificultad.js';
import FechaInput from './FechaInput.jsx';
import { NIVELES_CARGA, puntosDe, nivelDePuntos } from './carga.js';
import { sugerirCuatrimestre, proximoCuatrimestre } from './sugerencia.js';
import { MAX_LLAMADOS, estadoVenc, textoCorto, venceEl, fechaCorta, pctUsado } from './vencimiento.js';

// Estilos de las tarjetas personales (trabajo, proyectos externos, etc.)
const TIPOS_PERSONAL = {
  Trabajo: '#38bdf8',
  'Proyecto externo': '#f472b6',
  Voluntariado: '#a3e635',
  Otro: '#fbbf24',
};
const COLORES_PERSONAL = ['#38bdf8', '#f472b6', '#a3e635', '#fbbf24', '#fb7185', '#2dd4bf', '#c084fc', '#ffffff'];
const ESTILOS_PERSONAL = { relleno: 'Relleno', solido: 'Sólido', punteado: 'Punteado' };
const COLOR_CADENA = '#a855f7';

const PASO_X = 400;        // separacion entre cuatrimestres
const ANCHO_CARD = 280;    // ancho de una card de materia
const CUATS = 10;
// Borde derecho de la banda del 5° año. Una materia cuyo centro caiga mas a la
// derecha esta fuera del plan: son los cuatrimestres extra (atrasados).
const LIMITE_PLAN = CUATS * PASO_X + ANCHO_CARD + 45;

// Nodos de fondo: no se arrastran, no se seleccionan y no reciben clicks.
function ZonaAno({ data }) {
  return (
    <div className={`zona-ano ${data.extra ? 'extra' : ''}`} style={{ width: data.w, height: data.h }}>
      <div className="zona-ano-tag">{data.etiqueta}</div>
      {data.limite && (
        <div className="zona-ano-limite"><span>FIN DEL PLAN · 5 AÑOS</span></div>
      )}
      {data.linea && <div className="zona-ano-linea" />}
    </div>
  );
}

function ZonaIntercambio({ data }) {
  return (
    <div className="zona-intercambio" style={{ width: data.w, height: data.h }}>
      <div className="zona-intercambio-tag">
        ✈ INTERCAMBIO · C{data.cuat} · {data.cantidad} materia{data.cantidad === 1 ? '' : 's'}
      </div>
    </div>
  );
}

// Encabezado de cada cuatrimestre: número + dificultad según lo que tenga adentro
function ZonaCuat({ data }) {
  const nivel = data.carga ? NIVELES_CARGA[data.carga.nivel] : null;
  return (
    <div className="zona-cuat" style={{ width: data.w }}>
      <span className="zona-cuat-n">C{data.cuat}</span>
      {nivel ? (
        <>
          <span className="zona-cuat-dif" style={{ background: nivel.color }}>
            {nivel.texto} · {data.carga.indice} pts
          </span>
          <span className="zona-cuat-m">{data.carga.hechas === data.carga.cantidad ? '✓ ' : ''}{data.carga.cred} cr · {data.carga.cantidad} mat.</span>
        </>
      ) : (
        <span className="zona-cuat-m">{data.ocupado ? '✓ todo aprobado' : 'vacío'}</span>
      )}
    </div>
  );
}

// Definido afuera del componente: si se recrea en cada render, React Flow avisa.
const nodeTypes = { zonaAno: ZonaAno, zonaIntercambio: ZonaIntercambio, zonaCuat: ZonaCuat };

// Diez colores bien separados en el círculo cromático (sin rojo/rosa parecidos)
const cuatrimestreColores = ['#ff4d4d', '#ff9f1c', '#ffe14d', '#84e03a', '#19d3a0', '#22d3ee', '#3b82f6', '#a78bfa', '#e879f9', '#f1f5f9'];

// --- DEFINICIÓN DE RAMAS ---
const RAMAS = {
  BASICAS: { nombre: 'Ciencias Básicas', color: '#666' },

  GESTION: { nombre: 'Gestor de Proyectos', color: '#9966ff' },
  ESTRUCTURAL: { nombre: 'Estructural', color: '#ff4d4d' },
  VIAS: { nombre: 'Vías y Geotecnia', color: '#ff944d' },

  HIDRAULICO: { nombre: 'Hidráulico', color: '#00d4ff' },
  AMBIENTAL: { nombre: 'Ambiental', color: '#33cc33' },
  ELECTIVA: { nombre: 'Electivas', color: '#d38901' },
  PERSONAL: { nombre: 'Personal', color: '#38bdf8', oculta: true },
};


const findRecursiveAncestors = (nodeId, edges, results = new Set()) => {
  edges.forEach(edge => {
    if (edge.target === nodeId && !results.has(edge.source)) {
      results.add(edge.source);
      findRecursiveAncestors(edge.source, edges, results);
    }
  });
  return results;
};

const requisitosTexto = (el) => {
  const partes = [];
  if (el.corr?.length) partes.push('correlativas ' + el.corr.join(' + '));
  if (el.reqCred) partes.push(el.reqCred + ' créditos');
  return partes.length ? ' · requiere ' + partes.join(' y ') : '';
};

const normalizar = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const getDynamicColor = (sNode, tNode) => {
  const cuatSource = Math.round(sNode.position.x / 400);
  const cuatTarget = Math.round(tNode.position.x / 400);
  if (cuatSource === cuatTarget) return '#0072ff'; 
  const dx = tNode.position.x - sNode.position.x;
  if (dx < 450) return '#FF4444'; 
  if (dx < 850) return '#FF944D'; 
  return '#FFD600'; 
};

function MapaCivil() {
  const [nodes, setNodes] = useState([]);
  const [aprobadas, setAprobadas] = useState({});
  const [hoverNode, setHoverNode] = useState(null);
  const [selectedNode, setSelectedNode] = useState(null); // Nuevo: Materia seleccionada
  const [ramaFiltro, setRamaFiltro] = useState(null); // Nuevo: Filtro de rama
  const [isOpen, setIsOpen] = useState(false);
  const [showElectivas, setShowElectivas] = useState(false); // Nuevo: panel de electivas
  const [electivas, setElectivas] = useState({});            // Nuevo: { id: { cuat, cred } }
  const [busqueda, setBusqueda] = useState('');
  const [intercambio, setIntercambio] = useState(null); // cuatrimestre marcado como intercambio
  const [venc, setVenc] = useState({});                  // { id: { fecha, llamados } } cursadas aprobadas
  const [personales, setPersonales] = useState([]);      // tarjetas propias (trabajo, proyectos...)
  const [formPersonal, setFormPersonal] = useState(null); // formulario abierto (crear / editar)
  const [showGestion, setShowGestion] = useState(false);
  const [difOv, setDifOv] = useState({});                // dificultades corregidas en Gestión
  const [verCadena, setVerCadena] = useState(true);
  const { setViewport } = useReactFlow();
  // En pantallas táctiles las tarjetas no se arrastran salvo que se active el modo mover;
  // así el dedo sobre una tarjeta desplaza el mapa en vez de moverla sin querer.
  const esTactil = useMemo(() => window.matchMedia('(pointer: coarse)').matches, []);
  const moverTarjetas = !esTactil;

  const onNodeDoubleClick = useCallback((event, node) => {
    if (String(node.id).startsWith('__')) return;
    if (node.data?.esHub) { setShowElectivas(true); return; }
    if (node.data?.esPersonal || esTactil) return; // en el celular se aprueba desde el detalle
    setAprobadas(prev => {
      const nuevoEstado = { ...prev, [node.id]: !prev[node.id] };
      // Guardamos inmediatamente en el storage para no perder cambios
      localStorage.setItem('prog-v21', JSON.stringify(nuevoEstado));
      return nuevoEstado;
    });
  }, [esTactil]);

  // --- ELECTIVAS: agregar / quitar / editar ---
  const guardarElectivas = useCallback((next) => {
    localStorage.setItem('elec-v1', JSON.stringify(next));
    return next;
  }, []);

  const toggleElectiva = useCallback((el) => {
    setElectivas(prev => {
      const next = { ...prev };
      if (next[el.id]) {
        delete next[el.id];
        const pos = JSON.parse(localStorage.getItem('pos-v21') || '{}');
        delete pos[el.id];
        localStorage.setItem('pos-v21', JSON.stringify(pos));
        // si la sacamos del mapa, tambien limpiamos su estado de aprobada
        setAprobadas(ap => {
          if (!ap[el.id]) return ap;
          const { [el.id]: _, ...resto } = ap;
          localStorage.setItem('prog-v21', JSON.stringify(resto));
          return resto;
        });
      } else {
        next[el.id] = { cuat: 10 };
      }
      return guardarElectivas(next);
    });
  }, [guardarElectivas]);

  const cambiarCuatrimestre = useCallback((id, cuat) => {
    // Se mueve de columna: olvidamos la posicion vieja y sacamos el nodo
    // para que el efecto de sincronizacion lo vuelva a colocar donde va.
    const pos = JSON.parse(localStorage.getItem('pos-v21') || '{}');
    delete pos[id];
    localStorage.setItem('pos-v21', JSON.stringify(pos));
    setNodes(nds => nds.filter(nd => nd.id !== id));
    setElectivas(prev => {
      if (!prev[id]) return prev;
      return guardarElectivas({ ...prev, [id]: { ...prev[id], cuat } });
    });
  }, [guardarElectivas]);

  // Materias del plan + las electivas que el usuario eligio poner en el mapa
  const materiasActivas = useMemo(() => {
    const elegidas = Object.entries(electivas).map(([id, cfg]) => {
      const base = electivaPorId[id];
      if (!base) return null; // el catalogo cambio y esta electiva ya no existe
      return { ...base, cuat: cfg.cuat, rama: 'ELECTIVA', esElectiva: true };
    }).filter(Boolean);

    const propias = personales.map(p => ({
      id: p.id, nombre: p.nombre, cuat: p.cuat, cred: 0, rama: 'PERSONAL', esPersonal: true,
      color: p.color, estilo: p.estilo, tipo: p.tipo, nota: p.nota,
    }));

    return [...listaMaterias, ...elegidas, ...propias].sort((a, b) =>
      a.cuat !== b.cuat
        ? a.cuat - b.cuat
        : (a.esencial === b.esencial ? b.cred - a.cred : a.esencial ? -1 : 1)
    );
  }, [electivas, personales]);

  // --- TARJETAS PERSONALES: crear / editar / borrar ---
  const limpiarPosicion = (id) => {
    const pos = JSON.parse(localStorage.getItem('pos-v21') || '{}');
    delete pos[id];
    localStorage.setItem('pos-v21', JSON.stringify(pos));
  };

  const guardarPersonal = useCallback((f) => {
    const nombre = f.nombre.trim();
    if (!nombre) return;
    const existente = personales.find(p => p.id === f.id);
    if (existente && existente.cuat !== f.cuat) {
      limpiarPosicion(f.id);
      setNodes(nds => nds.filter(nd => nd.id !== f.id));
    }
    const nueva = { ...f, nombre, id: f.id || `P-${Date.now()}` };
    const next = existente ? personales.map(p => (p.id === f.id ? nueva : p)) : [...personales, nueva];
    localStorage.setItem('personal-v1', JSON.stringify(next));
    setPersonales(next);
    setFormPersonal(null);
  }, [personales]);

  const borrarPersonal = useCallback((id) => {
    limpiarPosicion(id);
    const next = personales.filter(p => p.id !== id);
    localStorage.setItem('personal-v1', JSON.stringify(next));
    setPersonales(next);
    setSelectedNode(null);
    setFormPersonal(null);
  }, [personales]);

  // --- VENCIMIENTO DE LA CURSADA ---
  const editarVenc = useCallback((id, campo, valor) => {
    setVenc(prev => {
      const next = { ...prev, [id]: { ...(prev[id] || {}), [campo]: valor } };
      if (!next[id].fecha && !next[id].llamados) delete next[id];
      localStorage.setItem('venc-v1', JSON.stringify(next));
      return next;
    });
  }, []);

  // Correlativas del plan + las que aportan las electivas elegidas.
  // "todas" manda para calcular disponibilidad; "visibles" son las que se
  // pueden dibujar porque los dos extremos estan en el mapa.
  const correlativas = useMemo(() => {
    const deElectivas = Object.keys(electivas).flatMap(id => {
      const base = electivaPorId[id];
      return (base?.corr || []).map(source => ({ id: `e-${source}-${id}`, source, target: id }));
    });
    return [...correlativasBase, ...deElectivas];
  }, [electivas]);

  const idsEnMapa = useMemo(() => new Set(materiasActivas.map(m => m.id)), [materiasActivas]);

  const correlativasVisibles = useMemo(
    () => correlativas.filter(e => idsEnMapa.has(e.source) && idsEnMapa.has(e.target)),
    [correlativas, idsEnMapa]
  );

  // Carga inicial del storage
  useEffect(() => {
    setAprobadas(JSON.parse(localStorage.getItem('prog-v21') || '{}'));
    setElectivas(JSON.parse(localStorage.getItem('elec-v1') || '{}'));
    setIntercambio(JSON.parse(localStorage.getItem('intercambio-v1') || 'null'));
    setVenc(JSON.parse(localStorage.getItem('venc-v1') || '{}'));
    setPersonales(JSON.parse(localStorage.getItem('personal-v1') || '[]'));
    setVerCadena(JSON.parse(localStorage.getItem('cadena-v1') || 'true'));
    setDifOv(JSON.parse(localStorage.getItem('dif-v1') || '{}'));
    // Vista inicial legible: arranca en el cuatrimestre 1 con unos 5 cuatrimestres a la vista
    // (el botón de encuadre del mapa sigue mostrando todo).
    setTimeout(() => {
      const zoom = Math.max(0.4, Math.min(0.85, window.innerWidth / (5.6 * 400)));
      setViewport({ x: -(400 - 70) * zoom, y: 115 * zoom + 24, zoom });
    }, 600);
  }, [setViewport]);

  // Sincroniza los nodos cuando cambian las materias activas, respetando posiciones
  useEffect(() => {
    const savedPos = JSON.parse(localStorage.getItem('pos-v21') || '{}');
    setNodes(prev => {
      const posPrevias = Object.fromEntries(prev.map(nd => [nd.id, nd.position]));
      // Las que no tienen lugar guardado (nuevas) van abajo de lo que ya haya en su columna,
      // así nunca quedan encima de otra tarjeta.
      const fondoPorCol = {};
      const conocida = (m) => posPrevias[m.id] || savedPos[m.id];
      materiasActivas.forEach(m => {
        const p = conocida(m);
        if (!p) return;
        const col = Math.round(p.x / 400);
        fondoPorCol[col] = Math.max(fondoPorCol[col] ?? 0, p.y + 180);
      });
      return materiasActivas.map(m => {
        let pos = conocida(m);
        if (!pos) {
          const y = fondoPorCol[m.cuat] ?? 0;
          fondoPorCol[m.cuat] = y + 180;
          pos = { x: m.cuat * 400, y };
        }
        return {
          id: m.id,
          sourcePosition: Position.Right,
          targetPosition: Position.Left,
          data: { ...m },
          position: pos,
          className: 'materia-card',
        };
      });
    });
  }, [materiasActivas]);

  const onNodeDragStop = useCallback((event, node) => {
    const currentPos = JSON.parse(localStorage.getItem('pos-v21') || '{}');
    currentPos[node.id] = node.position;
    localStorage.setItem('pos-v21', JSON.stringify(currentPos));
  }, []);

  // Celular: mover la tarjeta seleccionada con botones (una columna / un lugar)
  const moverSeleccion = useCallback((dx, dy) => {
    setNodes(nds => {
      const n = nds.find(x => x.id === hoverNode);
      if (!n) return nds;
      const colActual = Math.round(n.position.x / PASO_X);
      let nx = n.position.x, ny = n.position.y;
      let swapId = null, swapY = null;
      if (dx) {
        const col = Math.min(CUATS + 2, Math.max(1, colActual + dx));
        if (col === colActual) return nds;
        nx = col * PASO_X;
        const enDestino = nds.filter(x => !x.data?.esHub && Math.round(x.position.x / PASO_X) === col);
        ny = enDestino.reduce((m, x) => Math.max(m, x.position.y + 180), 0);
      } else {
        const col = colActual;
        const ordenados = nds.filter(x => Math.round(x.position.x / PASO_X) === col).sort((a, b) => a.position.y - b.position.y);
        const i = ordenados.findIndex(x => x.id === n.id);
        const otro = ordenados[i + dy];
        if (otro) { ny = otro.position.y; swapId = otro.id; swapY = n.position.y; }
        else if (dy < 0) return nds;
        else ny = n.position.y + 180;
      }
      const pos = JSON.parse(localStorage.getItem('pos-v21') || '{}');
      pos[n.id] = { x: nx, y: ny };
      if (swapId) pos[swapId] = { x: n.position.x, y: swapY };
      localStorage.setItem('pos-v21', JSON.stringify(pos));
      return nds.map(x => x.id === n.id ? { ...x, position: { x: nx, y: ny } }
        : x.id === swapId ? { ...x, position: { x: x.position.x, y: swapY } } : x);
    });
  }, [hoverNode]);

  // Alto que tiene que cubrir el fondo: hasta la card mas baja de todo el mapa
  const altoMapa = useMemo(() => {
    const max = nodes.reduce((m, nd) => Math.max(m, nd.position.y + (nd.height || 150)), 0);
    return Math.max(max + 90, 720);
  }, [nodes]);

  const rangoIntercambio = intercambio
    ? { x0: intercambio * PASO_X - 30, x1: intercambio * PASO_X - 30 + ANCHO_CARD + 60 }
    : null;

  // Una materia esta "adentro" si su centro cae dentro del recuadro
  const materiasEnIntercambio = useMemo(() => {
    if (!rangoIntercambio) return [];
    return nodes.filter(nd => {
      if (nd.data?.esHub) return false;
      const centro = nd.position.x + ANCHO_CARD / 2;
      return centro >= rangoIntercambio.x0 && centro <= rangoIntercambio.x1;
    });
  }, [nodes, rangoIntercambio?.x0, rangoIntercambio?.x1]); // eslint-disable-line react-hooks/exhaustive-deps

  // Cuatrimestres extra: los que aparecen a la derecha del fin del plan.
  // Solo existen si hay materias ahi, y se derivan de la posicion real.
  const cuatsExtra = useMemo(() => {
    const encontrados = new Set();
    nodes.forEach(nd => {
      if (nd.position.x + ANCHO_CARD / 2 <= LIMITE_PLAN) return;
      encontrados.add(Math.max(CUATS + 1, Math.round(nd.position.x / PASO_X)));
    });
    return [...encontrados].sort((a, b) => a - b);
  }, [nodes]);

  // Límites del mapa: poco aire alrededor del año y el 1er cuatrimestre (izquierda/arriba);
  // a la derecha hasta 2 cuatrimestres más allá del plan y abajo hasta 9 materias de alto,
  // más un margen para poder moverse con comodidad.
  const MAX_FILAS = 9;
  const limitesMapa = useMemo(() => {
    const ultima = Math.max(CUATS + 2, ...cuatsExtra);
    const abajo = Math.min(altoMapa, MAX_FILAS * 180 + 40);
    return [
      [PASO_X - 230, -300],
      [ultima * PASO_X + ANCHO_CARD + 280, abajo + 280],
    ];
  }, [cuatsExtra, altoMapa]);

  // Zoom mínimo: el área visible nunca puede ser más grande que el mapa, así no se ve negro de sobra
  const [ventana, setVentana] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const f = () => setVentana({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  const zoomMinimo = useMemo(() => {
    const ancho = limitesMapa[1][0] - limitesMapa[0][0];
    const alto = limitesMapa[1][1] - limitesMapa[0][1];
    return Math.min(1, Math.max(0.1, ventana.w / ancho, (ventana.h - 56) / alto));
  }, [limitesMapa, ventana]);

  // Las tarjetas tampoco se pueden arrastrar fuera de esa zona
  const limiteTarjetas = useMemo(() => [
    [PASO_X - 30, 0],
    [limitesMapa[1][0] - 40, MAX_FILAS * 180],
  ], [limitesMapa]);

  // Carga de cada cuatrimestre: es GRUPAL, la suma del esfuerzo de todas sus materias
  // (aprobadas o no). Una materia difícil pesa más que una fácil (peso creciente) y
  // muchas fáciles juntas también suman: 24 créditos de dificultad media = 24 puntos.
  const difMedia = useCallback((id) => {
    const [c, a] = difOv[id] || dificultadBase[id] || DIFICULTAD_POR_DEFECTO;
    return (c + a) / 2;
  }, [difOv]);

  const cargas = useMemo(() => {
    const columnas = {};
    nodes.forEach(nd => {
      if (nd.data?.esHub || nd.data?.esPersonal) return;
      const col = Math.round(nd.position.x / PASO_X);
      (columnas[col] ||= []).push(nd.data);
    });
    const resultado = {};
    Object.entries(columnas).forEach(([col, lista]) => {
      const cred = lista.reduce((acc, m) => acc + m.cred, 0);
      const puntos = Math.round(puntosDe(lista.map(m => ({ cred: m.cred, dif: difMedia(m.id) }))));
      const hechas = lista.filter(m => aprobadas[m.id]).length;
      resultado[col] = { indice: puntos, nivel: nivelDePuntos(puntos), cred, cantidad: lista.length, hechas };
    });
    return resultado;
  }, [nodes, aprobadas, difMedia]);

  const nodosFondo = useMemo(() => {
    const fondo = [];

    // Una banda por año, cada una cubre dos cuatrimestres
    for (let ano = 1; ano <= CUATS / 2; ano++) {
      const cuatIzq = ano * 2 - 1;
      fondo.push({
        id: `__ano-${ano}`,
        type: 'zonaAno',
        draggable: false, selectable: false, zIndex: 1,
        // React Flow deja el nodo en visibility:hidden hasta que lo mide;
        // como no pasamos sus cambios de dimension, le damos el tamano ya hecho.
        width: PASO_X + ANCHO_CARD + 90, height: altoMapa + 115,
        style: { pointerEvents: 'none' },
        position: { x: cuatIzq * PASO_X - 45, y: -115 },
        data: {
          w: PASO_X + ANCHO_CARD + 90,
          h: altoMapa + 115,
          etiqueta: `${ano}° AÑO`,
          linea: ano < CUATS / 2,
          limite: ano === CUATS / 2,
        },
      });
    }

    // Una banda por cada cuatrimestre extra que tenga materias
    cuatsExtra.forEach((cuat, i) => {
      fondo.push({
        id: `__extra-${cuat}`,
        type: 'zonaAno',
        draggable: false, selectable: false, zIndex: 1,
        width: ANCHO_CARD + 90, height: altoMapa + 115,
        style: { pointerEvents: 'none' },
        position: { x: cuat * PASO_X - 45, y: -115 },
        data: {
          w: ANCHO_CARD + 90,
          h: altoMapa + 115,
          etiqueta: `EXTRA · C${cuat}`,
          extra: true,
          linea: i < cuatsExtra.length - 1,
        },
      });
    });

    // Encabezado de cada cuatrimestre (los 10 del plan + los extra)
    const ocupadas = new Set(nodes.filter(nd => !nd.data?.esHub && !nd.data?.esPersonal).map(nd => Math.round(nd.position.x / PASO_X)));
    [...Array.from({ length: CUATS }, (_, i) => i + 1), ...cuatsExtra].forEach(cuat => {
      fondo.push({
        id: `__cuat-${cuat}`,
        type: 'zonaCuat',
        draggable: false, selectable: false, zIndex: 3,
        width: ANCHO_CARD, height: 34,
        style: { pointerEvents: 'none' },
        position: { x: cuat * PASO_X, y: -62 },
        data: { w: ANCHO_CARD, cuat, carga: cargas[cuat], ocupado: ocupadas.has(cuat) },
      });
    });

    if (rangoIntercambio) {
      fondo.push({
        id: '__intercambio',
        type: 'zonaIntercambio',
        draggable: false, selectable: false, zIndex: 2,
        width: ANCHO_CARD + 60, height: altoMapa + 65,
        style: { pointerEvents: 'none' },
        position: { x: rangoIntercambio.x0, y: -65 },
        data: {
          w: ANCHO_CARD + 60,
          h: altoMapa + 65,
          cuat: intercambio,
          cantidad: materiasEnIntercambio.length,
        },
      });
    }

    return fondo;
  }, [altoMapa, intercambio, rangoIntercambio?.x0, materiasEnIntercambio.length, cuatsExtra, cargas, nodes]); // eslint-disable-line react-hooks/exhaustive-deps

  const cambiarIntercambio = useCallback((cuat) => {
    setIntercambio(cuat);
    localStorage.setItem('intercambio-v1', JSON.stringify(cuat));
  }, []);

  const stats = useMemo(() => {
    const credsPlan = listaMaterias.reduce((acc, m) => aprobadas[m.id] ? acc + m.cred : acc, 0);
    const entradas = Object.entries(electivas);
    const credDe = (id) => electivaPorId[id]?.cred || 0;
    const elegidos = entradas.reduce((acc, [id]) => acc + credDe(id), 0);
    const aprobadosElec = entradas.reduce((acc, [id]) => aprobadas[id] ? acc + credDe(id) : acc, 0);
    // El plan pide 30 creditos de electivas: lo que sobre no suma al total de la carrera
    const creds = credsPlan + Math.min(aprobadosElec, CREDITOS_ELECTIVAS_REQ);
    return {
      creds,
      elegidos,
      aprobadosElec,
      cantidad: entradas.length,
      porc: ((creds / TOTAL_CREDITOS_CARRERA) * 100).toFixed(1),
    };
  }, [aprobadas, electivas]);

  const materiasDisponibles = useMemo(() => {
    return materiasActivas.filter(m => {
      if (m.esHub || m.esPersonal || aprobadas[m.id]) return false;
      // Con la cursada aprobada y vigente solo falta el final: no hay que cursarla
      const ev = estadoVenc(venc[m.id]);
      if (ev && !ev.agotada) return false;
      const requeridas = correlativas.filter(e => e.target === m.id);
      const correlativasOK = requeridas.every(e => aprobadas[e.source]);
      const creditosOK = m.reqCred ? stats.creds >= m.reqCred : true;
      return correlativasOK && creditosOK;
    });
  }, [aprobadas, stats.creds, materiasActivas, correlativas, venc]);

  // Materias sin aprobar cuya correlativa "roja" (la del cuatrimestre siguiente)
  // todavia no se desbloquea: hay que rendirlas antes de cualquier otra cosa.
  const urgentes = useMemo(() => {
    const mapa = new Set();
    // solo se marcan las que ya se pueden cursar: el resto no se puede accionar todavía
    const disponibles = new Set(materiasDisponibles.map(m => m.id));
    const porId = new Map(nodes.map(n => [n.id, n]));
    correlativasVisibles.forEach(e => {
      if (aprobadas[e.source] || aprobadas[e.target]) return;
      const s = porId.get(e.source), t = porId.get(e.target);
      if (!s || !t || s.data?.esHub || t.data?.esHub) return;
      // solo la correlativa del cuatrimestre inmediato siguiente
      if (Math.round(t.position.x / PASO_X) - Math.round(s.position.x / PASO_X) !== 1) return;
      if (disponibles.has(e.source)) mapa.add(e.source);
    });
    return mapa;
  }, [nodes, correlativasVisibles, aprobadas, materiasDisponibles]);

  // Cadena crítica: la secuencia más larga de materias sin aprobar donde cada una
  // es correlativa de la siguiente. Marca el mínimo de cuatrimestres que faltan.
  const cadenaCritica = useMemo(() => {
    const pendientes = new Set(
      materiasActivas.filter(m => !m.esHub && !m.esPersonal && !aprobadas[m.id]).map(m => m.id)
    );
    const aristas = correlativasVisibles.filter(e => pendientes.has(e.source) && pendientes.has(e.target));
    const sale = {}, entra = {};
    aristas.forEach(e => {
      (sale[e.source] ||= []).push(e.target);
      (entra[e.target] ||= []).push(e.source);
    });
    const memo = (mapa, cache) => {
      const f = (id) => {
        if (cache[id]) return cache[id];
        cache[id] = 1 + Math.max(0, ...(mapa[id] || []).map(f));
        return cache[id];
      };
      return f;
    };
    const abajo = memo(sale, {}), arriba = memo(entra, {});
    // Se marca UNA sola cadena (la más larga; si hay empate, la de más créditos)
    const cred = (id) => materiasActivas.find(m => m.id === id)?.cred || 0;
    let max = 0;
    pendientes.forEach(id => { max = Math.max(max, abajo(id) + arriba(id) - 1); });
    const ids = new Set();
    if (max >= 2) {
      const inicios = [...pendientes].filter(id => arriba(id) === 1 && abajo(id) === max).sort((x, y) => cred(y) - cred(x));
      let actual = inicios[0];
      while (actual) {
        ids.add(actual);
        const sig = (sale[actual] || []).filter(t => abajo(t) === abajo(actual) - 1).sort((x, y) => cred(y) - cred(x));
        actual = sig[0];
      }
    }
    return { ids, largo: max };
  }, [materiasActivas, correlativasVisibles, aprobadas]);

  // --- Cuatrimestre sugerido ---
  const [verSugerido, setVerSugerido] = useState(false);
  const [cuatDestino, setCuatDestino] = useState(1);
  const [periodo, setPeriodo] = useState(() => proximoCuatrimestre().periodo);
  const anioProximo = proximoCuatrimestre().anio;

  const sugerencia = useMemo(() => {
    if (!verSugerido) return null;
    const pendientes = new Set(materiasActivas.filter(m => !m.esHub && !m.esPersonal && !aprobadas[m.id]).map(m => m.id));
    return sugerirCuatrimestre({
      disponibles: materiasDisponibles.map(m => ({ id: m.id, nombre: m.nombre, cred: m.cred, cuat: m.esElectiva ? 99 : m.cuat, dif: difMedia(m.id), esElectiva: !!m.esElectiva })),
      aristas: correlativasVisibles.filter(e => pendientes.has(e.source) && pendientes.has(e.target)),
      urgentes, cadena: cadenaCritica.ids, periodo,
    });
  }, [verSugerido, periodo, materiasActivas, materiasDisponibles, aprobadas, correlativasVisibles, urgentes, cadenaCritica, difMedia]);

  // Primera columna desde la que corresponde, con la paridad del cuatrimestre elegido (impar = 1°)
  const destinoPara = (desde, p) => ((desde % 2 === 1) === (p === 1) ? desde : desde + 1);

  const abrirSugerido = () => {
    // por defecto: la primera columna que todavía tiene materias sin aprobar
    const cols = nodes.filter(nd => !nd.data?.esHub && !nd.data?.esPersonal && !aprobadas[nd.id]).map(nd => Math.round(nd.position.x / PASO_X));
    const prox = proximoCuatrimestre().periodo;
    setPeriodo(prox);
    setCuatDestino(destinoPara(cols.length ? Math.max(1, Math.min(...cols)) : 1, prox));
    setVerSugerido(true);
  };

  const aplicarSugerido = () => {
    const ids = new Set(sugerencia.materias.map(m => m.id));
    // se apilan debajo de lo que ya haya en esa columna
    const base = nodes.filter(nd => !ids.has(nd.id) && !nd.id.startsWith('__') && Math.round(nd.position.x / PASO_X) === cuatDestino)
      .reduce((mx, nd) => Math.max(mx, nd.position.y + 180), 0);
    const guardadas = JSON.parse(localStorage.getItem('pos-v21') || '{}');
    const nuevas = {};
    sugerencia.materias.forEach((m, i) => { nuevas[m.id] = { x: cuatDestino * PASO_X, y: base + i * 180 }; });
    Object.assign(guardadas, nuevas);
    localStorage.setItem('pos-v21', JSON.stringify(guardadas));
    setNodes(nds => nds.map(nd => nuevas[nd.id] ? { ...nd, position: nuevas[nd.id] } : nd));
    setVerSugerido(false);
  };

  // Materias puestas en un cuatrimestre anterior (o igual) al de una correlativa
  // que todavía no aprobaste: así no se pueden cursar.
  const ordenMal = useMemo(() => {
    const mapa = new Map();
    const porId = new Map(nodes.map(n => [n.id, n]));
    correlativasVisibles.forEach(e => {
      if (aprobadas[e.source] || aprobadas[e.target]) return;
      const s = porId.get(e.source), t = porId.get(e.target);
      if (!s || !t || s.data?.esHub || t.data?.esHub) return;
      if (Math.round(s.position.x / PASO_X) < Math.round(t.position.x / PASO_X)) return;
      if (!mapa.has(e.target)) mapa.set(e.target, []);
      mapa.get(e.target).push(s.data.nombre);
    });
    return mapa;
  }, [nodes, correlativasVisibles, aprobadas]);

  const listaVencimientos = useMemo(() => {
    return Object.keys(venc)
      .filter(id => !aprobadas[id])
      .map(id => {
        const estado = estadoVenc(venc[id]);
        const m = materiasActivas.find(x => x.id === id);
        return estado && m ? { id, nombre: m.nombre, estado } : null;
      })
      .filter(Boolean)
      .sort((a, b) => (a.estado.agotada === b.estado.agotada ? a.estado.dias - b.estado.dias : a.estado.agotada ? -1 : 1));
  }, [venc, aprobadas, materiasActivas]);

  const ancestors = useMemo(() => {
    if (!hoverNode) return new Set();
    return findRecursiveAncestors(hoverNode, correlativasVisibles);
  }, [hoverNode, correlativasVisibles]);

  const selectedM = useMemo(() => materiasActivas.find(m => m.id === selectedNode), [selectedNode, materiasActivas]);

  const edges = useMemo(() => {
    return correlativasVisibles.map(e => {
      const isUnlock = hoverNode === e.source;
      if (!isUnlock) return { ...e, style: { opacity: 0 } };
      const sNode = nodes.find(n => n.id === e.source);
      const tNode = nodes.find(n => n.id === e.target);
      const color = sNode && tNode ? getDynamicColor(sNode, tNode) : '#444';
      return {
        ...e, animated: true,
        style: { stroke: color, strokeWidth: 5, opacity: 1 },
        markerEnd: { type: MarkerType.ArrowClosed, color, width: 25, height: 25 }
      };
    }).filter(e => e.style.opacity > 0);
  }, [hoverNode, nodes, correlativasVisibles]);

  return (
    <div className="main-container">
      <style>{`
        .main-container { position: fixed; inset: 0; background: #000; overflow: hidden; font-family: 'Inter', sans-serif; }
        .materia-card { 
          background: #0d0d0d; color: #fff; padding: 25px 10px; border-radius: 12px; 
          width: 280px; text-align: center; border: 4px solid #333; cursor: grab;
          transition: all 0.3s ease;
        }
        .materia-card.electiva { border-style: dashed !important; background: #14100a; }
        .materia-card.aprobada { opacity: 0.5; background: #064e3b; border-color: #10b981 !important; }
        .materia-card.hub { border-style: dashed !important; background: #14100a; cursor: pointer; }
        .materia-card.hub:hover { background: #1f1809; }
        .materia-card.fade { opacity: 0.08; filter: blur(1px); }
        .materia-card.urgente { outline: 3px solid #ff4444; outline-offset: 5px; }
        .materia-card.highlight { border-width: 5px; box-shadow: 0 0 30px; }
        
        .materia-nombre { font-size: 21px; font-weight: 900; line-height: 1.1; margin-bottom: 8px; color: #fff; }
        .cr-tag { position: absolute; top: -16px; right: 12px; background: #111; padding: 4px 10px; border-radius: 8px; font-size: 11px; border: 1px solid #444; color: #fff; }
        
        .side-panel { 
          position: absolute; top: 0; left: 0; height: 100%; z-index: 1000;
          background: rgba(10,10,10,0.98); border-right: 1px solid #333;
          transform: translateX(${isOpen ? '0' : '-100%'});
          transition: transform 0.4s ease-out; width: 430px; max-width: 92vw; padding: 30px; color: #fff; overflow-y: auto;
          box-sizing: border-box; overscroll-behavior: contain;
        }

        .detail-panel {
          position: absolute; top: 0; right: 0; height: 100%; z-index: 1000;
          background: #0d0d0d; border-left: 1px solid #333;
          transform: translateX(${selectedNode ? '0' : '100%'});
          transition: transform 0.3s ease; width: 420px; max-width: 92vw; padding: 30px; color: #fff;
          box-sizing: border-box; overflow-y: auto; overscroll-behavior: contain;
        }

        .barra-sel { position: fixed; left: 8px; right: 8px; bottom: 8px; z-index: 40; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 8px 10px; background: #111; border: 1px solid #333; border-radius: 12px; box-shadow: 0 6px 24px rgba(0,0,0,.6); }
        .bs-info { flex: 1 1 100%; min-width: 0; display: flex; flex-direction: column; }
        .bs-info b { font-size: 13px; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .bs-info span { font-size: 11px; color: #888; }
        .bs-mover { display: flex; gap: 4px; flex: 1; }
        .bs-mover button { flex: 1; }
        .bs-info span { font-size: 11px; color: #888; }
        .barra-sel button { background: #1c1c1c; color: #ddd; border: 1px solid #333; border-radius: 8px; min-width: 38px; height: 38px; font-size: 14px; cursor: pointer; }
        .barra-sel .bs-det { background: #f59e0b; color: #000; border-color: #f59e0b; font-weight: 700; font-size: 12px; padding: 0 10px; }
        .barra-top { position: absolute; top: 0; left: 0; right: 0; height: 56px; padding: 0 14px; z-index: 50; display: flex; align-items: center; justify-content: space-between; gap: 12px; background: #0a0a0a; border-bottom: 1px solid #1c1c1c; }
        .main-container .react-flow { top: 56px !important; height: calc(100% - 56px) !important; }
        .barra-grupo { display: flex; gap: 8px; }
        .tb { white-space: nowrap; flex-shrink: 0; background: #141414; color: #ddd; border: 1px solid #333; padding: 9px 15px; border-radius: 10px; cursor: pointer; font-size: 13px; font-weight: 700; font-family: inherit; display: inline-flex; align-items: center; gap: 7px; transition: background .15s, border-color .15s; }
        .tb:hover { background: #222; border-color: #555; color: #fff; }
        .tb.dorado { color: #f0b429; border-color: #5a4310; }
        .tb.dorado:hover { border-color: #d38901; }
        .tb.celeste { color: #38bdf8; border-color: #17435a; }
        .tb.verde { color: #4ade80; border-color: #1c4a2e; }
        .tb.verde:hover { border-color: #4ade80; }
        .tb.celeste:hover { border-color: #38bdf8; }
        .tb-n { background: #d38901; color: #000; border-radius: 10px; padding: 1px 7px; font-size: 11px; font-weight: 800; }
                .filtros-top { display: flex; gap: 6px; background: #121212; padding: 5px; border-radius: 12px; border: 1px solid #222; }
        .filtro-select { display: none; background: #121212; color: #ddd; border: 1px solid #2a2a2a; border-radius: 10px; padding: 9px 12px; font-size: 13px; font-weight: 700; font-family: inherit; outline: none; }
        @media (max-width: 1500px) { .filtros-top { display: none; } .filtro-select { display: block; } }
        @media (max-width: 900px) { .tb { padding: 9px 11px; } .barra-grupo { gap: 5px; } }
        @media (max-width: 760px) {
          .campo, .fecha-campo, .side-panel input, .elec-panel input, .modal select { font-size: 16px; }
          .barra-top { padding: 0 8px; gap: 6px; }
          .tb-t { display: none; }
          .tb { padding: 0; width: 40px; height: 40px; justify-content: center; font-size: 16px; position: relative; }
          .tb-n { position: absolute; top: -5px; right: -5px; font-size: 10px; padding: 0 5px; }
          .filtro-select { min-width: 0; flex: 1; max-width: 140px; font-size: 12px; padding: 9px 6px; }
          .barra-grupo { gap: 5px; }
        }
        .filter-btn { white-space: nowrap; border: none; padding: 6px 12px; border-radius: 8px; color: #fff; cursor: pointer; font-size: 11px; font-weight: 800; opacity: 0.4; transition: 0.2s; text-transform: uppercase; }
        .filter-btn.active { opacity: 1; transform: scale(1.05); }

        .disp-item { background: #1a1a1a; padding: 12px; border-radius: 8px; margin-bottom: 8px; border-left: 4px solid #d38901; font-size: 14px; }
        
        /* --- FONDO: bandas de año y zona de intercambio --- */
        .zona-ano { position: relative; pointer-events: none; }
        .zona-ano-tag {
          position: absolute; top: 0; left: 50%; transform: translateX(-50%);
          color: #2e2e2e; font-size: 40px; font-weight: 900; letter-spacing: 10px; white-space: nowrap;
        }
        .zona-ano-linea {
          position: absolute; top: 0; right: 0; height: 100%;
          border-right: 2px dashed #232323;
        }
        .zona-ano-limite {
          position: absolute; top: 0; right: 0; height: 100%;
          border-right: 3px solid rgba(239, 68, 68, 0.5);
        }
        .zona-ano-limite span {
          position: absolute; top: 130px; right: 16px;
          writing-mode: vertical-rl; white-space: nowrap;
          color: rgba(239, 68, 68, 0.7); font-size: 13px; font-weight: 900; letter-spacing: 5px;
        }
        .zona-ano.extra .zona-ano-tag {
          color: rgba(239, 68, 68, 0.32); font-size: 26px; letter-spacing: 5px;
        }
        .zona-intercambio {
          position: relative; pointer-events: none;
          border: 3px dashed #38bdf8; border-radius: 26px;
          background: rgba(56, 189, 248, 0.07);
          box-shadow: inset 0 0 90px rgba(56, 189, 248, 0.13);
        }
        .zona-intercambio-tag {
          position: absolute; top: -15px; left: 50%; transform: translateX(-50%);
          background: #38bdf8; color: #00141f; white-space: nowrap;
          font-size: 12px; font-weight: 900; letter-spacing: 1px;
          padding: 5px 15px; border-radius: 20px;
        }

        .sp-select {
          width: 100%; background: #151515; border: 1px solid #2a2a2a; border-radius: 8px;
          padding: 10px 12px; color: #fff; font-size: 13px; outline: none; margin-top: 10px;
        }
        .sp-select:focus { border-color: #38bdf8; }

        .bloque-intercambio { background: #0b1a22; border: 1px solid #38bdf8; border-radius: 12px; padding: 16px; margin-top: 28px; }
        .bloque-disp { margin-top: 28px; }
        .disp-titulo { display: flex; justify-content: space-between; align-items: baseline; font-size: 14px; color: #d38901; text-transform: uppercase; margin: 0 0 12px; font-weight: 800; }
        .disp-titulo span { font-size: 12px; color: #888; text-transform: none; font-weight: 600; }
        .disp-vacio { color: #555; font-size: 13px; line-height: 1.5; }

        /* encabezado de cada cuatrimestre */
        .zona-cuat { display: flex; align-items: center; justify-content: center; gap: 8px; height: 34px; pointer-events: none; white-space: nowrap; }
        .zona-cuat-n { font-size: 20px; font-weight: 900; color: #aaa; }
        .zona-cuat-dif { font-size: 11px; font-weight: 800; color: #fff; padding: 4px 10px; border-radius: 12px; }
        .zona-cuat-m { font-size: 11px; color: #666; font-weight: 600; }

        /* etiquetas sobre las cards */
        .tag-abajo { position: absolute; bottom: -13px; font-size: 10px; font-weight: 800; padding: 3px 9px; border-radius: 8px; background: #111; border: 1px solid; white-space: nowrap; }
        .tag-venc { right: 12px; }
        .tag-orden { left: 12px; color: #ffb020; border-color: #ffb020; }
        .bloque { background: #121212; border: 1px solid #222; border-radius: 12px; padding: 16px; margin-top: 28px; }
        .bloque h3 { font-size: 14px; text-transform: uppercase; margin: 0 0 10px; font-weight: 800; }
        .bloque p { font-size: 12px; color: #777; line-height: 1.5; margin: 8px 0 0; }
        .btn-fila { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
        .chip { background: #161616; color: #888; border: 1px solid #2e2e2e; border-radius: 8px; padding: 7px 12px; font-size: 12px; font-weight: 700; cursor: pointer; }
        .chip.on { background: #2a2a2a; color: #fff; border-color: #555; }
        .campo { width: 100%; background: #151515; border: 1px solid #2a2a2a; border-radius: 8px; padding: 10px 12px; color: #fff; font-size: 13px; outline: none; margin-top: 6px; font-family: inherit; }
        .campo:focus { border-color: #d38901; }
        .fila-fecha { display: flex; gap: 8px; align-items: center; }
        .fecha-cursada { display: flex; align-items: center; gap: 10px; margin-top: 6px; }
        .fecha-meses { display: flex; gap: 6px; }
        .fecha-meses .chip { padding: 10px 16px; }
        .fecha-tres { display: flex; align-items: center; gap: 6px; margin-top: 6px; color: #666; }
        .fecha-campo { background: #151515; border: 1px solid #2a2a2a; border-radius: 8px; padding: 10px 6px; color: #fff; font-size: 14px; text-align: center; outline: none; font-family: inherit; }
        .fecha-campo:focus { border-color: #d38901; }
        .fecha-campo.mala { border-color: #ff4444; }
        .venc-aviso { font-size: 11px; color: #ffb020; margin-top: 8px; }
        .fila-fecha .campo { margin-top: 6px; flex: 1; }
        .fila-fecha .chip { margin-top: 6px; padding: 10px 14px; }
        .venc-estado { margin-top: 18px; }
        .venc-num { font-size: 32px; font-weight: 800; line-height: 1; letter-spacing: -.5px; }
        .venc-num small { font-size: 13px; font-weight: 600; color: #888; letter-spacing: 0; }
        .venc-barra { height: 4px; background: #222; border-radius: 4px; margin: 12px 0 10px; overflow: hidden; }
        .venc-barra div { height: 100%; border-radius: 4px; }
        .venc-detalle { font-size: 12px; color: #999; }
        .venc-detalle b { color: #ddd; }
        .sug-resumen { display: flex; gap: 12px; align-items: center; margin: 14px 0 6px; font-size: 13px; color: #aaa; }
        .sug-item { background: #121212; border: 1px solid #222; border-radius: 10px; padding: 10px 12px; margin-top: 8px; }
        .sug-cab { display: flex; gap: 10px; align-items: baseline; font-size: 14px; }
        .sug-cab b { flex: 1; }
        .sug-cr { color: #888; font-size: 12px; }
        .sug-dif { font-size: 12px; font-weight: 700; }
        .sug-motivo { font-size: 11px; color: #777; margin-top: 4px; }
        .sug-pie { font-size: 11px; color: #666; margin-top: 14px; line-height: 1.5; }
        .venc-ayuda { font-size: 12px; color: #777; margin: 14px 0 0; line-height: 1.5; }
        .etq { display: block; margin-top: 16px; font-size: 11px; color: #888; text-transform: uppercase; letter-spacing: 1px; }
        .swatch { width: 26px; height: 26px; border-radius: 50%; border: 3px solid transparent; cursor: pointer; padding: 0; }
        .swatch.on { border-color: #fff; }
        .modal-fondo { position: absolute; inset: 0; z-index: 1500; background: rgba(0,0,0,.65); display: flex; align-items: center; justify-content: center; }
        .modal { background: #0d0d0d; border: 1px solid #333; border-radius: 16px; padding: 26px; width: 420px; max-width: 92vw; max-height: 90vh; overflow-y: auto; color: #fff; box-sizing: border-box; }
        .modal h2 { margin: 0 0 6px; font-size: 20px; }
        .materia-card.personal { cursor: grab; }

        /* La atribucion de React Flow queda a la vista ahora que el canvas
           encuadra exacto: la integramos al tema oscuro en vez de ocultarla. */
        .react-flow__attribution { background: rgba(0,0,0,0.55); padding: 2px 5px; }
        .react-flow__attribution a { color: #3a3a3a; font-size: 9px; }

        /* --- PANEL DE ELECTIVAS --- */
        .elec-panel {
          position: absolute; top: 0; right: 0; height: 100%; z-index: 1100;
          background: #0a0a0a; border-left: 1px solid #333; width: 440px; max-width: 92vw;
          transform: translateX(${showElectivas ? '0' : '100%'});
          transition: transform 0.35s cubic-bezier(.4,0,.2,1);
          padding: 26px 24px 60px; color: #fff; overflow-y: auto;
          box-sizing: border-box; overscroll-behavior: contain;
          box-shadow: -20px 0 60px rgba(0,0,0,0.8);
        }
        /* Los hijos tambien miden con el padding incluido: si no, un input
           al 100% se pasa del ancho util y aparece scroll horizontal. */
        .side-panel, .side-panel *, .detail-panel, .detail-panel *, .elec-panel, .elec-panel * { box-sizing: border-box; }
        .side-panel, .detail-panel, .elec-panel { overflow-x: hidden; }

        .elec-head { display: flex; justify-content: space-between; align-items: flex-start; }
        .elec-x { background: none; border: none; color: #666; font-size: 22px; cursor: pointer; line-height: 1; }
        .elec-x:hover { color: #fff; }
        .elec-bar { background: #222; height: 8px; border-radius: 4px; overflow: hidden; margin: 18px 0 6px; }
        .elec-nota { font-size: 11px; color: #555; line-height: 1.5; margin: 10px 0 18px; }
        .elec-search {
          width: 100%; background: #151515; border: 1px solid #2a2a2a; border-radius: 8px;
          padding: 11px 14px; color: #fff; font-size: 14px; outline: none; margin-bottom: 6px;
        }
        .elec-search:focus { border-color: #d38901; }
        .elec-cat { font-size: 11px; color: #d38901; text-transform: uppercase; letter-spacing: 1.5px; margin: 26px 0 10px; }
        .elec-item { background: #131313; border: 1px solid #222; border-radius: 10px; margin-bottom: 7px; overflow: hidden; transition: border-color .2s; }
        .elec-item.on { border-color: #d38901; background: #1a1508; }
        .elec-row { display: flex; align-items: center; gap: 12px; padding: 13px 14px; cursor: pointer; }
        .elec-row:hover { background: rgba(255,255,255,0.04); }
        .elec-check {
          flex: none; width: 24px; height: 24px; border-radius: 6px; border: 1px solid #3a3a3a;
          display: grid; place-items: center; font-size: 14px; font-weight: 900; color: #666;
        }
        .elec-item.on .elec-check { background: #d38901; border-color: #d38901; color: #000; }
        .elec-nom { font-size: 14px; font-weight: 600; line-height: 1.25; display: block; }
        .elec-meta { font-size: 10.5px; color: #6b6b6b; margin-top: 4px; display: block; letter-spacing: .2px; }
        .elec-item.on .elec-meta { color: #9a8352; }
        .elec-cfg { display: flex; align-items: flex-end; gap: 10px; padding: 12px 14px 13px; border-top: 1px solid #241d0c; }
        .elec-cfg label { font-size: 10px; color: #888; text-transform: uppercase; letter-spacing: .5px; display: flex; flex-direction: column; gap: 5px; }
        .elec-cfg input, .elec-cfg select {
          background: #0a0a0a; border: 1px solid #333; border-radius: 6px; color: #fff;
          padding: 7px 9px; font-size: 13px; width: 78px; outline: none;
        }
        .elec-cfg input:focus, .elec-cfg select:focus { border-color: #d38901; }
        .elec-del { margin-left: auto; background: none; border: 1px solid #442; color: #a67; border-radius: 6px; padding: 8px 12px; font-size: 11px; cursor: pointer; font-weight: 700; }
        .elec-del:hover { background: #2a1010; color: #ff6b6b; border-color: #833; }
        .elec-vacio { color: #444; font-size: 13px; text-align: center; padding: 30px 0; }

      `}</style>

      {/* PANEL IZQUIERDO (PROGRESO) */}
      <div className="side-panel">
        <button onClick={() => setIsOpen(false)} style={{background:'none', border:'none', color:'#666', fontSize:'24px', cursor:'pointer', position:'absolute', top:'20px', right:'20px'}}>✕</button>
        <h2 style={{ fontWeight: 900 }}>ING CIVIL ITBA</h2>
        <div style={{ marginTop: '50px' }}>
          <span>Progreso</span><span style={{ float: 'right', color: '#d38901' }}>{stats.porc}%</span>
          <div style={{background:'#333', height:'10px', borderRadius:'5px', margin:'15px 0', overflow:'hidden'}}>
            <div style={{height:'100%', background:'#d38901', width:`${stats.porc}%`}}></div>
          </div>
          <p style={{ fontSize: '13px', color: '#888' }}>{stats.creds} / {TOTAL_CREDITOS_CARRERA} Créditos</p>
        </div>
        <div className="bloque-intercambio">
          <h3 style={{ fontSize: '14px', color: '#38bdf8', textTransform: 'uppercase', margin: 0 }}>Intercambio</h3>
          <select
            className="sp-select"
            value={intercambio ?? ''}
            onChange={e => cambiarIntercambio(e.target.value ? Number(e.target.value) : null)}
          >
            <option value="">Sin intercambio</option>
            {Array.from({ length: CUATS }, (_, i) => i + 1).map(c => (
              <option key={c} value={c}>Cuatrimestre {c}</option>
            ))}
          </select>
          <p style={{ fontSize: '12px', color: '#666', lineHeight: 1.5, marginTop: '10px' }}>
            {intercambio
              ? `${materiasEnIntercambio.length} materia${materiasEnIntercambio.length === 1 ? '' : 's'} dentro del recuadro. Arrastrá las que quieras cursar afuera.`
              : 'Marcá un cuatrimestre para encuadrarlo y armar ahí las materias del intercambio.'}
          </p>
        </div>

        <div className="bloque-disp">
          <h3 className="disp-titulo">
            Para cursar ahora
            <span>
              {materiasDisponibles.length} materia{materiasDisponibles.length === 1 ? '' : 's'} • {materiasDisponibles.reduce((a, m) => a + m.cred, 0)} créditos
            </span>
          </h3>
          {materiasDisponibles.length === 0 && (
            <p className="disp-vacio">Marcá materias como aprobadas y acá aparecen las que ya podés cursar.</p>
          )}
          {[...materiasDisponibles].sort((a, b) => a.cuat - b.cuat).map(m => (
            <div key={m.id} className="disp-item">
              <div style={{fontWeight: 700}}>{m.nombre}</div>
              <div style={{fontSize: '11px', color: '#888'}}>C{m.cuat} • {m.cred} Créditos{urgentes.has(m.id) ? ' • bloquea el próximo' : ''}</div>
            </div>
          ))}
        </div>

        {listaVencimientos.length > 0 && (
          <div className="bloque">
            <h3 style={{ color: '#ff944d' }}>⏳ Vencimientos</h3>
            {listaVencimientos.map(v => (
              <div key={v.id} className="disp-item" style={{ borderLeftColor: v.estado.color, cursor: 'pointer' }} onClick={() => setSelectedNode(v.id)}>
                <div style={{ fontWeight: 700 }}>{v.nombre}</div>
                <div style={{ fontSize: '11px', color: v.estado.color }}>
                  {v.estado.agotada
                    ? (v.estado.dias < 0 ? 'Cursada vencida: hay que recursar' : 'Sin llamados: hay que recursar')
                    : `${v.estado.dias} días • vence ${fechaCorta(venceEl(venc[v.id].fecha))}`}
                  {' '}• {v.estado.llamados}/{MAX_LLAMADOS} llamados
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="bloque" style={{ borderColor: cadenaCritica.ids.size ? COLOR_CADENA : '#222' }}>
          <h3 style={{ color: COLOR_CADENA }}>🔗 Cadena crítica</h3>
          <div className="btn-fila">
            <button className={`chip ${verCadena ? 'on' : ''}`} onClick={() => { setVerCadena(v => { localStorage.setItem('cadena-v1', JSON.stringify(!v)); return !v; }); }}>
              {verCadena ? 'Mostrada en el mapa' : 'Oculta'}
            </button>
          </div>
          <p>
            {cadenaCritica.ids.size
              ? `La secuencia de correlativas más larga que te falta tiene ${cadenaCritica.largo} materias: no podés terminar en menos de ${cadenaCritica.largo} cuatrimestres. Esa cadena va con recuadro violeta: demorarlas alarga la carrera.`
              : 'No te quedan materias encadenadas pendientes.'}
          </p>
        </div>

        <div className="bloque" style={{ marginBottom: 20 }}>
          <h3 style={{ color: '#aaa' }}>Cómo leer el mapa</h3>
          <p style={{ marginTop: 0 }}>
            <span style={{ color: '#ff4444' }}>■</span> recuadro rojo: rendila ya, habilita el cuatrimestre siguiente.<br />
            <span style={{ color: COLOR_CADENA }}>■</span> violeta: cadena crítica.<br />
            <span style={{ color: '#ffb020' }}>■</span> ⚠ orden: la tenés antes de su correlativa.<br />
            Encabezado C#: carga total del cuatrimestre (suma de todas sus materias, hechas o no).
          </p>
        </div>
      </div>

      {/* PANEL DERECHO (DETALLES DE EVALUACIÓN) */}
      <div className="detail-panel">
        <button onClick={() => setSelectedNode(null)} style={{float:'right', background:'none', border:'none', color:'#666', fontSize:'20px', cursor:'pointer'}}>✕</button>
        {selectedM?.esPersonal ? (
          <div>
            <div style={{background: selectedM.color, color: '#000', padding: '4px 10px', borderRadius: '4px', fontSize: '10px', fontWeight: 900, display: 'inline-block'}}>{selectedM.tipo.toUpperCase()}</div>
            <h2 style={{fontSize: '24px', margin: '15px 0', lineHeight: 1.1}}>{selectedM.nombre}</h2>
            <div style={{color: '#555'}}>Cuatrimestre {selectedM.cuat} • no cuenta créditos</div>
            {selectedM.nota && <p style={{color: '#999', fontSize: 14, lineHeight: 1.5, marginTop: 18, whiteSpace: 'pre-wrap'}}>{selectedM.nota}</p>}
            <button className="chip" style={{width: '100%', marginTop: 30, padding: 14}}
              onClick={() => setFormPersonal({ ...personales.find(p => p.id === selectedM.id) })}>EDITAR TARJETA</button>
            <button onClick={() => borrarPersonal(selectedM.id)}
              style={{width: '100%', marginTop: '10px', padding: '13px', borderRadius: '8px', background: 'none', color: '#a67', border: '1px solid #442', fontWeight: 700, cursor: 'pointer'}}>
              ELIMINAR
            </button>
          </div>
        ) : selectedM ? (
          <div>
            <div style={{background: RAMAS[selectedM.rama].color, padding: '4px 10px', borderRadius: '4px', fontSize: '10px', fontWeight: 900, display: 'inline-block'}}>{RAMAS[selectedM.rama].nombre}</div>
            <h2 style={{fontSize: '24px', margin: '15px 0', lineHeight: 1.1}}>{selectedM.nombre}</h2>
            <div style={{color: '#555', marginBottom: '10px'}}>
              {selectedM.id} • {selectedM.cred} Créditos
              {selectedM.esElectiva && <> • {selectedM.categoria}</>}
            </div>

            {!selectedM.esHub && !aprobadas[selectedM.id] && (
              <div className="bloque" style={{ marginTop: 22 }}>
                <h3 style={{ color: '#ff944d' }}>⏳ Cursada y finales</h3>
                <label className="etq" style={{ marginTop: 0 }}>Cursada aprobada en</label>
                <div className="fila-fecha">
                  <FechaInput
                    key={selectedM.id} value={venc[selectedM.id]?.fecha || ''}
                    onChange={f => editarVenc(selectedM.id, 'fecha', f)}
                  />
                </div>
                <label className="etq">Llamados de final usados</label>
                <div className="btn-fila" style={{ marginTop: 6 }}>
                  {Array.from({ length: MAX_LLAMADOS + 1 }, (_, n) => (
                    <button key={n} className={`chip ${(venc[selectedM.id]?.llamados || 0) === n ? 'on' : ''}`}
                      onClick={() => editarVenc(selectedM.id, 'llamados', n)}>{n}</button>
                  ))}
                </div>
                {(() => {
                  const e = estadoVenc(venc[selectedM.id]);
                  if (!e) return <p className="venc-ayuda">Cargá la fecha en que aprobaste la cursada. Vence al año y tenés {MAX_LLAMADOS} llamados.</p>;
                  const quedan = MAX_LLAMADOS - e.llamados;
                  return (
                    <div className="venc-estado">
                      <div className="venc-num" style={{ color: e.color }}>
                        {e.agotada ? (e.dias < 0 ? 'Vencida' : 'Sin llamados') : <>{e.dias}<small> días</small></>}
                      </div>
                      <div className="venc-barra"><div style={{ width: pctUsado(e.dias) + '%', background: e.color }} /></div>
                      <div className="venc-detalle">
                        {e.agotada ? 'Hay que recursar la materia.' : <>Vence el <b>{fechaCorta(venceEl(venc[selectedM.id].fecha))}</b> · {quedan} llamado{quedan === 1 ? '' : 's'} restante{quedan === 1 ? '' : 's'}</>}
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            <button
              onClick={() => {
                setAprobadas(p => {
                  const next = { ...p, [selectedM.id]: !p[selectedM.id] };
                  localStorage.setItem('prog-v21', JSON.stringify(next));
                  return next;
                });
              }}
              style={{width: '100%', marginTop: '40px', padding: '15px', borderRadius: '8px', background: aprobadas[selectedM.id] ? '#064e3b' : '#333', color: '#fff', border: 'none', fontWeight: 800, cursor: 'pointer'}}
            >
              {aprobadas[selectedM.id] ? 'MATERIA APROBADA ✓' : 'MARCAR COMO APROBADA'}
            </button>

            {selectedM.esElectiva && (
              <button
                onClick={() => { toggleElectiva(selectedM); setSelectedNode(null); }}
                style={{width: '100%', marginTop: '10px', padding: '13px', borderRadius: '8px', background: 'none', color: '#a67', border: '1px solid #442', fontWeight: 700, cursor: 'pointer'}}
              >
                QUITAR DEL MAPA
              </button>
            )}
          </div>
        ) : <p style={{marginTop: '100px', textAlign: 'center', color: '#333'}}>Selecciona una materia para ver detalles</p>}
      </div>

      {/* PANEL DE ELECTIVAS */}
      <div className="elec-panel">
        <div className="elec-head">
          <div>
            <h2 style={{ fontSize: '22px', margin: 0, fontWeight: 900 }}>ELECTIVAS</h2>
            <div style={{ fontSize: '12px', color: '#888', marginTop: '6px' }}>
              {stats.cantidad} elegida{stats.cantidad === 1 ? '' : 's'} • {stats.elegidos} de {CREDITOS_ELECTIVAS_REQ} créditos
            </div>
          </div>
          <button className="elec-x" onClick={() => setShowElectivas(false)}>✕</button>
        </div>

        <div className="elec-bar">
          <div style={{
            height: '100%',
            width: `${Math.min(100, (stats.elegidos / CREDITOS_ELECTIVAS_REQ) * 100)}%`,
            background: stats.elegidos >= CREDITOS_ELECTIVAS_REQ ? '#10b981' : '#d38901',
            transition: 'width .3s ease',
          }} />
        </div>
        <p className="elec-nota">
          Tocá una electiva para sumarla al mapa. Se agrega con sus créditos y correlativas reales; sólo elegís en qué cuatrimestre la ponés.
        </p>

        <input
          className="elec-search"
          placeholder="Buscar electiva..."
          value={busqueda}
          onChange={e => setBusqueda(e.target.value)}
        />

        {categoriasElectivas.map(categoria => {
          const items = electivasCatalogo.filter(el =>
            el.categoria === categoria && normalizar(el.nombre).includes(normalizar(busqueda))
          );
          if (!items.length) return null;
          return (
            <div key={categoria}>
              <h4 className="elec-cat">{categoria}</h4>
              {items.map(el => {
                const sel = electivas[el.id];
                return (
                  <div key={el.id} className={`elec-item ${sel ? 'on' : ''}`}>
                    <div className="elec-row" onClick={() => toggleElectiva(el)}>
                      <span className="elec-check">{sel ? '✓' : '+'}</span>
                      <span>
                        <span className="elec-nom">{el.nombre}</span>
                        <span className="elec-meta">
                          {el.id} · {el.cred} crédito{el.cred === 1 ? '' : 's'}{requisitosTexto(el)}
                        </span>
                      </span>
                    </div>
                    {sel && (
                      <div className="elec-cfg">
                        <label>
                          Cuatrimestre
                          <select value={sel.cuat} onChange={e => cambiarCuatrimestre(el.id, Number(e.target.value))}>
                            {Array.from({ length: 10 }, (_, i) => i + 1).map(c => (
                              <option key={c} value={c}>C{c}</option>
                            ))}
                          </select>
                        </label>
                        <button className="elec-del" onClick={() => toggleElectiva(el)}>Quitar del mapa</button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}

        {!electivasCatalogo.some(el => normalizar(el.nombre).includes(normalizar(busqueda))) && (
          <div className="elec-vacio">Ninguna electiva coincide con la búsqueda</div>
        )}
      </div>

      {/* BARRA SUPERIOR: accesos a la izquierda, filtros al centro, gestion a la derecha */}
      <div className="barra-top">
        <div className="barra-grupo">
          <button className="tb" onClick={() => setIsOpen(true)} aria-label="Progreso" title="Progreso">☰<span className="tb-t"> Progreso</span></button>
          <button className="tb dorado" onClick={() => { setShowElectivas(true); setSelectedNode(null); }}>
            ★<span className="tb-t"> Electivas</span>{stats.cantidad > 0 && <span className="tb-n">{stats.cantidad}</span>}
          </button>
          <button className="tb verde" onClick={abrirSugerido} aria-label="Sugerido" title="Sugerido">✦<span className="tb-t"> Sugerido</span></button>
          <button className="tb celeste" onClick={() => setFormPersonal({ nombre: '', tipo: 'Trabajo', color: TIPOS_PERSONAL.Trabajo, estilo: 'relleno', cuat: 1, nota: '' })}>
            +<span className="tb-t"> Personal</span>
          </button>
        </div>
        <div className="filtros-top">
          <button className={`filter-btn ${!ramaFiltro ? 'active' : ''}`} onClick={() => setRamaFiltro(null)} style={{background: '#444'}}>Todas</button>
          {Object.entries(RAMAS).filter(([, rama]) => !rama.oculta).map(([key, rama]) => (
            <button key={key} className={`filter-btn ${ramaFiltro === key ? 'active' : ''}`} onClick={() => setRamaFiltro(key)} style={{background: rama.color}}>{rama.nombre}</button>
          ))}
        </div>
        <select className="filtro-select" value={ramaFiltro || ''} onChange={e => setRamaFiltro(e.target.value || null)}>
          <option value="">Todas las ramas</option>
          {Object.entries(RAMAS).filter(([, r]) => !r.oculta).map(([k, r]) => <option key={k} value={k}>{r.nombre}</option>)}
        </select>
        <div className="barra-grupo">
          <button className="tb" onClick={() => setShowGestion(true)} aria-label="Gestión" title="Gestión">▤<span className="tb-t"> Gestión</span></button>
        </div>
      </div>

      {verSugerido && sugerencia && (
        <div className="modal-fondo" onClick={() => setVerSugerido(false)}>
          <div className="modal" style={{ width: 520 }} onClick={e => e.stopPropagation()}>
            <h2 style={{ margin: 0 }}>Cuatrimestre sugerido</h2>
            <div className="btn-fila" style={{ marginTop: 12, alignItems: 'center' }}>
              {[1, 2].map(p => (
                <button key={p} className={`chip ${periodo === p ? 'on' : ''}`}
                  onClick={() => { setPeriodo(p); setCuatDestino(c => destinoPara(c, p)); }}>
                  {p}° cuatrimestre{p === proximoCuatrimestre().periodo ? ` ${anioProximo} (el que viene)` : ''}
                </button>
              ))}
            </div>
            {sugerencia.materias.length === 0 ? (
              <p style={{ color: '#888', marginTop: 16 }}>No hay materias disponibles para cursar con lo que tenés aprobado.</p>
            ) : (
              <>
                <div className="sug-resumen">
                  <span>{sugerencia.cred} créditos</span>
                  <span>{sugerencia.materias.length} materias</span>
                  <span className="zona-cuat-dif" style={{ background: NIVELES_CARGA[sugerencia.nivel].color }}>
                    {NIVELES_CARGA[sugerencia.nivel].texto} · {sugerencia.puntos} pts
                  </span>
                </div>
                {sugerencia.materias.map(m => (
                  <div key={m.id} className="sug-item">
                    <div className="sug-cab">
                      <b>{m.nombre}</b>
                      <span className="sug-cr">{m.cred} cr</span>
                      <span className="sug-dif" style={{ color: m.dif >= 4 ? '#ff8a65' : m.dif <= 2.5 ? '#6ee7a0' : '#e6c34a' }}>dif. {m.dif.toFixed(1)}</span>
                    </div>
                    <div className="sug-motivo">{m.motivos.join(' · ') || 'disponible'}</div>
                  </div>
                ))}
                <div className="sug-pie">
                  Se arma con ~24 créditos y como máximo 3 materias duras. No incluye las que ya tienen la cursada aprobada (solo falta el final).
                </div>
                <label className="etq">Colocar en el cuatrimestre</label>
                <div className="fila-fecha">
                  <input className="campo" type="number" min="1" max={CUATS + 2} value={cuatDestino}
                    onChange={e => setCuatDestino(Math.max(1, Number(e.target.value) || 1))} />
                  <button className="chip on" style={{ marginTop: 6, padding: '10px 16px' }} onClick={aplicarSugerido}>Colocar en el mapa</button>
                </div>
              </>
            )}
            <button className="chip" style={{ width: '100%', marginTop: 14, padding: 11 }} onClick={() => setVerSugerido(false)}>Cerrar</button>
          </div>
        </div>
      )}

      {formPersonal && (
        <div className="modal-fondo" onClick={() => setFormPersonal(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h2>{formPersonal.id ? 'Editar tarjeta' : 'Nueva tarjeta personal'}</h2>
            <div style={{ color: '#666', fontSize: 12 }}>Para trabajo, proyectos externos o lo que ocupe tu cuatrimestre. No suma créditos.</div>

            <label className="etq">Nombre</label>
            <input className="campo" autoFocus value={formPersonal.nombre} maxLength={40} placeholder="Ej: Trabajo part-time"
              onChange={e => setFormPersonal(f => ({ ...f, nombre: e.target.value }))} />

            <label className="etq">Tipo</label>
            <div className="btn-fila" style={{ marginTop: 6 }}>
              {Object.entries(TIPOS_PERSONAL).map(([t, c]) => (
                <button key={t} className={`chip ${formPersonal.tipo === t ? 'on' : ''}`}
                  onClick={() => setFormPersonal(f => ({ ...f, tipo: t, color: c }))}>{t}</button>
              ))}
            </div>

            <label className="etq">Color</label>
            <div className="btn-fila" style={{ marginTop: 8 }}>
              {COLORES_PERSONAL.map(c => (
                <button key={c} className={`swatch ${formPersonal.color === c ? 'on' : ''}`} style={{ background: c }}
                  onClick={() => setFormPersonal(f => ({ ...f, color: c }))} />
              ))}
            </div>

            <label className="etq">Estilo</label>
            <div className="btn-fila" style={{ marginTop: 6 }}>
              {Object.entries(ESTILOS_PERSONAL).map(([k, t]) => (
                <button key={k} className={`chip ${formPersonal.estilo === k ? 'on' : ''}`}
                  onClick={() => setFormPersonal(f => ({ ...f, estilo: k }))}>{t}</button>
              ))}
            </div>

            <label className="etq">Cuatrimestre</label>
            <select className="campo" value={formPersonal.cuat} onChange={e => setFormPersonal(f => ({ ...f, cuat: Number(e.target.value) }))}>
              {Array.from({ length: CUATS }, (_, i) => i + 1).map(c => <option key={c} value={c}>Cuatrimestre {c}</option>)}
            </select>

            <label className="etq">Nota (opcional)</label>
            <textarea className="campo" rows={3} value={formPersonal.nota} maxLength={200} placeholder="Horarios, fechas importantes…"
              onChange={e => setFormPersonal(f => ({ ...f, nota: e.target.value }))} />

            <div className="btn-fila" style={{ marginTop: 22 }}>
              <button className="chip on" style={{ flex: 1, padding: 12, background: formPersonal.color, color: '#000', border: 'none' }}
                onClick={() => guardarPersonal(formPersonal)}>{formPersonal.id ? 'GUARDAR' : 'CREAR TARJETA'}</button>
              <button className="chip" style={{ padding: 12 }} onClick={() => setFormPersonal(null)}>Cancelar</button>
            </div>
          </div>
        </div>
      )}

      {showGestion && (
        <Gestion
          filas={catalogoCompleto}
          ramas={RAMAS}
          aprobadas={aprobadas}
          creditos={stats.creds}
          electivasEnMapa={electivas}
          venc={venc}
          onClose={() => {
            setDifOv(JSON.parse(localStorage.getItem('dif-v1') || '{}'));
            setShowGestion(false);
          }}
        />
      )}

      {esTactil && hoverNode && (() => {
        const m = materiasActivas.find(x => x.id === hoverNode);
        if (!m) return null;
        return (
          <div className="barra-sel" role="toolbar" aria-label="Acciones de la materia">
            <div className="bs-info"><b>{m.nombre}</b><span>{m.id} · {m.cred} cr</span></div>
            <div className="bs-mover">
              <button onClick={() => moverSeleccion(-1, 0)} aria-label="Mover al cuatrimestre anterior">◀</button>
              <button onClick={() => moverSeleccion(0, -1)} aria-label="Subir">▲</button>
              <button onClick={() => moverSeleccion(0, 1)} aria-label="Bajar">▼</button>
              <button onClick={() => moverSeleccion(1, 0)} aria-label="Mover al cuatrimestre siguiente">▶</button>
            </div>
            <button className="bs-det" onClick={() => { setSelectedNode(hoverNode); setHoverNode(null); }}>Detalle</button>
            <button className="bs-x" onClick={() => setHoverNode(null)} aria-label="Deseleccionar">✕</button>
          </div>
        );
      })()}

      <ReactFlow
        nodeTypes={nodeTypes}
        minZoom={zoomMinimo}
        translateExtent={limitesMapa}
        nodesDraggable={moverTarjetas}
        nodes={[...nodosFondo, ...nodes.map(n => {
          const isTarget = hoverNode && correlativasVisibles.some(e => e.source === hoverNode && e.target === n.id);
          const isSource = ancestors.has(n.id);
          const isFaded = (ramaFiltro && ramaFiltro !== n.data.rama);
          
          const esP = !!n.data.esPersonal;
          let borderColor = isFaded
            ? '#111'
            : esP
              ? n.data.color
              : (ramaFiltro === n.data.rama || n.data.rama === 'ELECTIVA')
                ? RAMAS[n.data.rama].color
                : '#333';
          let boxShadow = (ramaFiltro === n.data.rama) ? `0 0 40px ${RAMAS[n.data.rama].color}` : "none";
          let hClass = "";

          if (hoverNode) {
            if (n.id === hoverNode) hClass = "active";
            else if (isTarget || isSource) {
              const hNode = nodes.find(x => x.id === hoverNode);
              const color = getDynamicColor(isTarget ? hNode : n, isTarget ? n : hNode);
              borderColor = color;
              boxShadow = `0 0 35px ${color}`;
            } else hClass = "fade";
          }

          const enCadena = verCadena && !hoverNode && !ramaFiltro && cadenaCritica.ids.has(n.id);
          if (enCadena) boxShadow = `0 0 0 4px ${COLOR_CADENA}`;

          const estiloPersonal = esP ? {
            ...(n.data.estilo === 'relleno' ? { background: `${n.data.color}26` } : {}),
            ...(n.data.estilo === 'punteado' ? { borderStyle: 'dashed' } : {}),
          } : {};
          const estVenc = !aprobadas[n.id] ? estadoVenc(venc[n.id]) : null;
          const avisoOrden = ordenMal.get(n.id);

          return {
            ...n,
            extent: limiteTarjetas,
            zIndex: 10,
            className: `materia-card ${n.data.esHub ? 'hub' : ''} ${n.data.esElectiva ? 'electiva' : ''} ${esP ? 'personal' : ''} ${aprobadas[n.id] ? 'aprobada' : ''} ${urgentes.has(n.id) && !hoverNode && !ramaFiltro ? 'urgente' : ''} ${hClass} ${isFaded ? 'fade' : ''} ${ramaFiltro === n.data.rama ? 'highlight' : ''}`,
            style: {
              ...n.style, boxShadow, ...estiloPersonal,
              borderTopColor: borderColor,
              borderRightColor: borderColor,
              borderBottomColor: borderColor,
              borderLeftColor: esP ? n.data.color : RAMAS[n.data.rama].color,
              borderLeftWidth: '8px',
              borderLeftStyle: 'solid',
            },
            data: { ...n.data, label: n.data.esHub ? (
              <>
                <span className="cr-tag">{stats.elegidos} / {CREDITOS_ELECTIVAS_REQ}</span>
                <div className="materia-nombre">★ Electivas</div>
                <div style={{fontSize: '11px', opacity: 0.6}}>
                  {stats.cantidad === 0 ? 'Click para elegir' : `${stats.cantidad} elegida${stats.cantidad === 1 ? '' : 's'} • click para editar`}
                </div>
              </>
            ) : esP ? (
              <>
                <span className="cr-tag" style={{ color: n.data.color, borderColor: n.data.color }}>{n.data.tipo}</span>
                <div className="materia-nombre">{n.data.nombre}</div>
                {n.data.nota && <div style={{fontSize: '11px', opacity: 0.55, whiteSpace: 'pre-wrap'}}>{n.data.nota.length > 60 ? `${n.data.nota.slice(0, 60)}…` : n.data.nota}</div>}
              </>
            ) : (
              <>
                <span className="cr-tag">{n.data.cred} Créditos</span>
                <div className="materia-nombre">{n.data.nombre}</div>
                <div style={{fontSize: '12px', fontWeight: 800, color: cuatrimestreColores[n.data.cuat - 1] || '#aaa'}}>
                  C{n.data.cuat} • {n.data.esElectiva ? 'Electiva' : n.id}
                </div>
                {avisoOrden && (
                  <span className="tag-abajo tag-orden" title={`Está antes de su correlativa: ${avisoOrden.join(', ')}`}>⚠ ANTES DE SU CORRELATIVA</span>
                )}
                {estVenc && (
                  <span className="tag-abajo tag-venc" style={{ color: estVenc.color, borderColor: estVenc.color }}>
                    ⏳ {textoCorto(estVenc)} · {estVenc.llamados}/{MAX_LLAMADOS}
                  </span>
                )}
              </>
            )}
          };
        })]}
        edges={edges}
        onNodesChange={(c) => setNodes(nds => applyNodeChanges(c.filter(ch => !String(ch.id).startsWith('__')), nds))}
        onNodeDragStop={onNodeDragStop}
        onNodeClick={(e, n) => {
          if (String(n.id).startsWith('__')) return;
          if (n.data?.esHub) { setShowElectivas(true); setSelectedNode(null); return; }
          // Sin mouse no hay hover: el toque selecciona (resalta correlativas y muestra la barra de acciones)
          if (esTactil) { setHoverNode(n.id); return; }
          setSelectedNode(n.id);
        }}
        onNodeDoubleClick={onNodeDoubleClick}        
        onNodeMouseEnter={(_, n) => { if (!esTactil && !String(n.id).startsWith('__')) setHoverNode(n.id); }}
        onNodeMouseLeave={() => { if (!esTactil) setHoverNode(null); }}
        onPaneClick={() => { if (esTactil) setHoverNode(null); }}
      >
        <Background color="#111" variant="dots" />
        <Controls />
      </ReactFlow>
    </div>
  );
}

export default function App() { return <ReactFlowProvider><MapaCivil /></ReactFlowProvider>; }