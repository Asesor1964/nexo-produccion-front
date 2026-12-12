import { useState, useEffect } from 'react';
import { apiFetch } from '../services/api';
import { imprimirOrdenesCorrugado } from '../utils/imprimirOrdenCorrugado';
import ModalSincronizadorLote from './ModalSincronizadorLote';
import ModalEntrenamientoIA from './ModalEntrenamientoIA';

export default function PantallaProgramadorCorrugadora({ onIrAStock }) {
  const [anchos, setAnchos] = useState([]);
  const [claves, setClaves] = useState([]);
  const [pedidos, setPedidos] = useState([]);
  const [programas, setProgramas] = useState([]);
  const [papelesStock, setPapelesStock] = useState([]);
  const [catalogoPapeles, setCatalogoPapeles] = useState([]);
  const [modalTransitoAbierto, setModalTransitoAbierto] = useState(false);
  const [busquedaCatalogo, setBusquedaCatalogo] = useState('');
  const [recetasFormulas, setRecetasFormulas] = useState([]);
  const [origenPedidos, setOrigenPedidos] = useState('');
  const [cargando, setCargando] = useState(true);

  // Filtros y Parámetros del Cerebro IA
  const [claveSeleccionada, setClaveSeleccionada] = useState('');
  const [clavesCompatiblesExtra, setClavesCompatiblesExtra] = useState([]);
  const [ocultarClavesVacias, setOcultarClavesVacias] = useState(true);
  const [ordenesSeleccionadasIA, setOrdenesSeleccionadasIA] = useState([]);
  const [trimMaxPct, setTrimMaxPct] = useState(5.0);
  const [demasiaPlanchas, setDemasiaPlanchas] = useState(180);
  const [forzarOrdenId, setForzarOrdenId] = useState('');
  const [busquedaPedido, setBusquedaPedido] = useState('');
  const [forzarAnchoBobina, setForzarAnchoBobina] = useState('');

  // Propuestas calculadas por la IA y Plan Completo en Cascada
  const [propuestasIA, setPropuestasIA] = useState([]);
  const [calculandoIA, setCalculandoIA] = useState(false);
  const [planCompleto, setPlanCompleto] = useState(null);
  const [calculandoPlan, setCalculandoPlan] = useState(false);
  const [tramosPlanAprobados, setTramosPlanAprobados] = useState([]);

  // 🛠️ MESA DE FORZADO / OVERRIDE MANUAL & EDICIÓN DE COLA
  const [modoVista, setModoVista] = useState('IA'); // 'IA' | 'MANUAL' | 'COLA' | 'MATRIZ_CLAVES'
  const [bobinaManual, setBobinaManual] = useState(2050);
  const [pistasManuales, setPistasManuales] = useState([]); // [{ orden, salidas, reproceso_x2 }]
  const [metrosManuales, setMetrosManuales] = useState(500);
  const [editandoProgramaId, setEditandoProgramaId] = useState(null);
  const [autorizarSinStock, setAutorizarSinStock] = useState(false);
  const [soloAnchoActual, setSoloAnchoActual] = useState(true);

  // Selector de Papel Ideal vs Papel Alternativo Manual (Reserva de Stock)
  const [usarPapelAlternativo, setUsarPapelAlternativo] = useState(false);
  const [portabobinasManual, setPortabobinasManual] = useState({
    liner_ext: '', onda_1: '', entretapa: '', onda_2: '', onda_refuerzo: '', liner_int: ''
  });
  const [forzarDobleOndaManual, setForzarDobleOndaManual] = useState(false);
  const [usarDualArch, setUsarDualArch] = useState(false);
  const [motivoAlternativa, setMotivoAlternativa] = useState('');
  const [habilitarConversionAlAprobar, setHabilitarConversionAlAprobar] = useState(true);

  // Nuevo ancho de bobina para sumar al catálogo
  const [nuevoAnchoInput, setNuevoAnchoInput] = useState('');

  // Edición de Matriz de Equivalencias por Clave (TMC1, TMC5...)
  const [claveEditando, setClaveEditando] = useState(null);
  const [altDraft, setAltDraft] = useState({
    liner_ext: '', onda_1: '', entretapa: '', onda_2: '', onda_refuerzo: '', liner_int: ''
  });

  // Modales auxiliares
  const [modalSyncAbierto, setModalSyncAbierto] = useState(false);
  const [modalEntrenamientoAbierto, setModalEntrenamientoAbierto] = useState(false);

  // Solo claves de Corrugadora de Conversión (todas empiezan con "T")
  const esClaveCorrugadoraConversion = (claveStr) =>
    String(claveStr || '').trim().toUpperCase().startsWith('T');

  // Deduce la onda real según la 3ra letra de la clave (C, B, E, Z=CB, Y=CE, TSFAZ=SF)
  const deducirOndaPorClave = (claveStr, claveObj = null) => {
    if (claveObj?.onda) return String(claveObj.onda).trim().toUpperCase();
    const base = String(claveStr || '').trim().toUpperCase().split(/\s+/)[0];
    if (base === 'TSFAZ' || base.startsWith('TSF')) return 'SF';
    const letra3 = base.length >= 3 ? base[2] : '';
    if (letra3 === 'Z') return 'CB';
    if (letra3 === 'Y') return 'CE';
    if (letra3 === 'B') return 'B';
    if (letra3 === 'E') return 'E';
    if (letra3 === 'C') return 'C';
    return claveObj?.es_doble_onda ? 'CB' : 'C';
  };

  const cargarContexto = async () => {
    setCargando(true);
    try {
      const res = await apiFetch('/api/corrugadora/contexto');
      if (res.ok) {
        const data = await res.json();
        const listaClaves = data.claves || [];
        const listaPedidos = data.pedidos || [];
        setAnchos(data.anchos || []);
        setClaves(listaClaves);
        setPedidos(listaPedidos);
        setProgramas(data.programas || []);
        setPapelesStock(data.papeles_stock || []);
        setCatalogoPapeles(data.catalogo_papeles || []);
        setRecetasFormulas(data.recetas_formulas || []);
        setOrigenPedidos(data.origen_pedidos || '');

        if (!claveSeleccionada && listaClaves.length > 0) {
          const primeraTConPedidos = listaClaves.find(
            c => esClaveCorrugadoraConversion(c.clave) && listaPedidos.some(p => p.clave_material === c.clave)
          );
          const primeraT = listaClaves.find(c => esClaveCorrugadoraConversion(c.clave));
          if (primeraTConPedidos) setClaveSeleccionada(primeraTConPedidos.clave);
          else if (primeraT) setClaveSeleccionada(primeraT.clave);
        }
      }
    } catch (error) {
      console.error('Error cargando contexto de corrugadora:', error);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarContexto();
  }, []);

  const anchosActivos = anchos.filter(a => a.activo).map(a => a.ancho_mm);
  const anchoReferencia =
    modoVista === 'IA'
      ? (forzarAnchoBobina ? Number(forzarAnchoBobina) : 0)
      : (Number(bobinaManual) || 0);
  const infoClaveActual = claves.find(c => c.clave === claveSeleccionada) || null;
  const ondaClaveActual = deducirOndaPorClave(claveSeleccionada, infoClaveActual);
  const esDobleOndaActual = ondaClaveActual === 'CB' || ondaClaveActual === 'CE';

  const habilitarPapelDesdeCatalogo = async (item) => {
    const anchoDestino =
      (modoVista === 'IA' && forzarAnchoBobina ? Number(forzarAnchoBobina) : Number(bobinaManual)) || 0;
    const res = await apiFetch('/api/corrugadora/stock-papeles/transito', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        codigo: item.codigo,
        nombre: item.nombre || item.codigo,
        gramaje: Number(item.gramaje) || 125,
        tipo_papel: item.tipo_papel || 'EN TRANSITO',
        ancho_mm: anchoDestino

      })
    });
    const data = await res.json();
    if (res.ok) {
      setModalTransitoAbierto(false);
      alert(`✅ ${item.codigo} (${item.gramaje}g) habilitado en tránsito para ${anchoDestino} mm.`);
      cargarContexto();
    } else {
      alert(`❌ ${data.error}`);
    }
  };

  // Fórmulas Originales y Alternativas para la clave actual (exacta o base, ej: "TMZ390 RH" -> "TMZ390")
  const formulasClaveActual = recetasFormulas.filter(f => {
    const sel = String(claveSeleccionada || '').trim().toUpperCase();
    const base = sel.split(/\s+/)[0];
    return f.clave === sel || f.clave === base;
  });

  // Busca la mejor bobina en stock que coincida con un código de RECETAS.csv (priorizando el ancho activo)
  const buscarBobinaEnStockPorToken = (token, anchoPreferidoMm = 0) => {
    if (!token) return '';
    const t = String(token).trim().toUpperCase();
    const matchGr = t.match(/(\d{2,3})/);
    const gr = matchGr ? Number(matchGr[1]) : 0;
    const anchoObj = Number(anchoPreferidoMm) || 0;

    const coincideTipo = (p) => {
      const cod = String(p.codigo || '').trim().toUpperCase();
      const txt = `${cod} ${p.tipo_papel || ''} ${p.nombre || ''}`.toUpperCase();

      if (t.startsWith('B')) {
        return txt.includes('BLANCO') || /^B\d/.test(cod);
      }
      if (t.startsWith('K')) {
        return txt.includes('KRAFT') || /^K\d/.test(cod);
      }
      if (t.startsWith('TL')) {
        const esBlancoOKraft = txt.includes('BLANCO') || txt.includes('KRAFT') || /^(B|K)\d/.test(cod);
        if (esBlancoOKraft) return false;
        return txt.includes('TEST') || txt.includes('T.LINER') || txt.includes('TLINER') || txt.includes('LINER') || /^T\d/.test(cod);
      }
      if (t.startsWith('OE')) {
        return txt.includes('ENCOL') || /^OE\d/.test(cod);
      }
      if (t.startsWith('SQ')) {
        return txt.includes('SEMI') || /^S(Q)?\d/.test(cod);
      }
      if (t.startsWith('O')) {
        const esEncOSemi = txt.includes('ENCOL') || txt.includes('SEMI') || /^OE/.test(cod);
        if (esEncOSemi) return false;
        return txt.includes('ONDA') || txt.includes('MEDIUM') || txt.includes('FLUT') || /^O(C|N)?\d/.test(cod);
      }
      return false;
    };

    const tieneStockEnAncho = (p) => {
      if (Number(p.stock_kg) <= 0) return false;
      const ap = Number(p.ancho_mm) || 0;
      if (anchoObj > 0) return ap === anchoObj;
      return anchosActivos.includes(ap);
    };

    const ordenar = (lista) =>
      [...lista].sort((a, b) => {
        const difA = gr > 0 ? Math.abs(Number(a.gramaje) - gr) : 0;
        const difB = gr > 0 ? Math.abs(Number(b.gramaje) - gr) : 0;
        if (difA !== difB) return difA - difB;
        return Number(b.stock_kg || 0) - Number(a.stock_kg || 0);
      });

    const delTipo = papelesStock.filter(coincideTipo);

    // 1. Prioridad máxima: con stock en el ancho elegido y gramaje exacto (o ±5g)
    const enAnchoExacto = ordenar(delTipo.filter(p => tieneStockEnAncho(p) && (gr === 0 || Number(p.gramaje) === gr)));
    if (enAnchoExacto.length > 0) return enAnchoExacto[0].codigo;

    const enAnchoCercano = ordenar(delTipo.filter(p => tieneStockEnAncho(p) && gr > 0 && Math.abs(Number(p.gramaje) - gr) <= 5));
    if (enAnchoCercano.length > 0) return enAnchoCercano[0].codigo;

    // 2. Fallback: cualquier ancho con gramaje exacto o más cercano
    const globalExacto = ordenar(delTipo.filter(p => gr === 0 || Number(p.gramaje) === gr));
    if (globalExacto.length > 0) return globalExacto[0].codigo;

    const globalCercano = ordenar(delTipo);
    if (globalCercano.length > 0) return globalCercano[0].codigo;

    // 3. Respaldo en Catálogo Oficial
    const enCat = catalogoPapeles.find(p => coincideTipo(p) && (gr === 0 || Number(p.gramaje) === gr));
    return enCat?.codigo || '';
  };

  const evaluarDisponibilidadFormulaReceta = (f, anchoMm) => {
    const tokens = [f.liner_ext, f.onda_1, f.entretapa, f.onda_2, f.onda_refuerzo, f.liner_int].filter(Boolean);
    if (tokens.length === 0) return { completa: false, faltan: 0, faltantesTokens: [], sinStockAncho: false };
    const anchoNum = Number(anchoMm) || 0;

    // Verificar primero si existen bobinas con stock en ese ancho específico
    if (anchoNum > 0) {
      const hayAlgoEnAncho = papelesStock.some(p => Number(p.ancho_mm) === anchoNum && Number(p.stock_kg) > 0);
      if (!hayAlgoEnAncho) {
        return { completa: false, faltan: tokens.length, faltantesTokens: tokens, sinStockAncho: true };
      }
    }

    const faltantesTokens = [];
    for (const tok of tokens) {
      const cod = buscarBobinaEnStockPorToken(tok, anchoNum);
      const tieneStock = cod && papelesStock.some((p) => {
        if (p.codigo !== cod || Number(p.stock_kg) <= 0) return false;
        const ap = Number(p.ancho_mm) || 0;
        if (anchoNum > 0) return ap === anchoNum;
        return anchosActivos.includes(ap);
      });
      if (!tieneStock && !faltantesTokens.includes(tok)) {
        faltantesTokens.push(tok);
      }
    }
    return { completa: faltantesTokens.length === 0, faltan: faltantesTokens.length, faltantesTokens, sinStockAncho: false };
  };

  // Busca una bobina real del stock a partir de código oficial o texto de CLAVES.csv
  const buscarPapelStockPorIdeal = (textoIdeal, gramajeIdeal, esBlanco = false, anchoPreferidoMm = 0) => {
    if (!papelesStock.length && !catalogoPapeles.length) return null;
    const txt = String(textoIdeal || '').trim().toUpperCase();
    const gr = Number(gramajeIdeal) || 0;
    const anchoObj = Number(anchoPreferidoMm) || 0;

    // 0. Coincidencia directa por código oficial guardado en Matriz Claves (ej: "T08 RAI", "OE11 RAI")
    if (txt) {
      const porCodAncho = papelesStock.find(
        p => String(p.codigo || '').trim().toUpperCase() === txt && anchoObj > 0 && Number(p.ancho_mm) === anchoObj
      );
      if (porCodAncho) return porCodAncho;

      const porCod = papelesStock.find(p => String(p.codigo || '').trim().toUpperCase() === txt);
      if (porCod) return porCod;

      const enCat = catalogoPapeles.find(p => String(p.codigo || '').trim().toUpperCase() === txt);
      if (enCat) return enCat;
    }

    const filtrarPorTipo = (fn) => papelesStock.filter(fn);
    let candidatos = [];

    if (esBlanco || txt.includes('BLANCO')) {
      candidatos = filtrarPorTipo(p => String(p.tipo_papel || '').toUpperCase().includes('BLANCO') || String(p.nombre || '').toUpperCase().includes('BLANCO'));
    } else if (txt.includes('ENC')) {
      candidatos = filtrarPorTipo(p => String(p.tipo_papel || '').toUpperCase().includes('ENCOL') || String(p.nombre || '').toUpperCase().includes('ENCOL'));
      if (candidatos.length === 0) {
        candidatos = filtrarPorTipo(p => String(p.tipo_papel || '').toUpperCase().includes('ONDA'));
      }
    } else if (txt.includes('KRAFT')) {
      candidatos = filtrarPorTipo(p => String(p.tipo_papel || '').toUpperCase().includes('KRAFT'));
    } else if (txt.includes('LINER') || txt.includes('TEST')) {
      candidatos = filtrarPorTipo(p => String(p.tipo_papel || '').toUpperCase().includes('TEST') || String(p.tipo_papel || '').toUpperCase().includes('LINER'));
    } else if (txt.includes('SEMI')) {
      candidatos = filtrarPorTipo(p => String(p.tipo_papel || '').toUpperCase().includes('SEMI'));
    } else if (txt.includes('ONDA') || txt.includes('MED')) {
      candidatos = filtrarPorTipo(p => String(p.tipo_papel || '').toUpperCase().includes('ONDA'));
    }

    if (candidatos.length === 0) return null;

    const exactos = candidatos
      .filter(p => gr > 0 && Number(p.gramaje) === gr)
      .sort((a, b) => Number(b.stock_kg || 0) - Number(a.stock_kg || 0));
    if (exactos.length > 0) return exactos[0];

    return [...candidatos].sort(
      (a, b) => Math.abs(Number(a.gramaje) - gr) - Math.abs(Number(b.gramaje) - gr) || (Number(b.stock_kg || 0) - Number(a.stock_kg || 0))
    )[0];
  };

  const formatearPapelAsignado = (obj) => {
    if (!obj) return null;
    return {
      codigo: obj.codigo,
      nombre: obj.nombre,
      gramaje: obj.gramaje,
      tipo_papel: obj.tipo_papel || '',
      fabricante: obj.fabricante || obj.proveedor || ''
    };
  };

  // Resuelve los portabobinas reales desde Stock (soporta SF 2/3, Simple 3/4 y Doble 5/6)
  const resolverPortabobinasDesdeStock = (claveMat, recetaObj, anchoPreferidoMm = 0) => {
    const claveNorm = String(claveMat || '').trim().toUpperCase();
    const base = claveNorm.split(/\s+/)[0];
    const esBlanco = claveNorm.includes('BLANCO');
    const rec = recetaObj || claves.find(c => c.clave === claveNorm) || claves.find(c => c.clave === base) || {};
    const formulaOrig =
      recetasFormulas.find(f => (f.clave === claveNorm || f.clave === base) && f.formula_tipo === 'ORIGINAL') ||
      recetasFormulas.find(f => f.clave === claveNorm || f.clave === base) ||
      null;

    const ondaRes = deducirOndaPorClave(claveNorm, rec);
    const esSF = ondaRes === 'SF';
    const esDoble = Boolean(!esSF && (rec.es_doble_onda || formulaOrig?.es_doble_onda || ondaRes === 'CB' || ondaRes === 'CE'));
    const esDual = Boolean(rec.es_dual_arch || formulaOrig?.es_dual_arch);

    const resolverPuesto = (tokenFormula, idealTxt, idealGr, blancoFlag = false) => {
      if (tokenFormula) {
        const cod = buscarBobinaEnStockPorToken(tokenFormula, anchoPreferidoMm);
        const pap = papelesStock.find(p => p.codigo === cod) || catalogoPapeles.find(p => p.codigo === cod);
        if (pap) return formatearPapelAsignado(pap);
      }
      const papIdeal = buscarPapelStockPorIdeal(idealTxt, idealGr, blancoFlag, anchoPreferidoMm);
      return formatearPapelAsignado(papIdeal);
    };

    const resultado = {};
    if (!esSF) {
      const p1 = resolverPuesto(formulaOrig?.liner_ext, rec.liner_ext_ideal, rec.liner_ext_gramaje, esBlanco);
      if (p1) resultado.liner_ext = p1;
    }

    const p2 = resolverPuesto(formulaOrig?.onda_1, rec.medium_ideal, rec.onda1_gramaje, false);
    if (p2) resultado.onda_1 = p2;

    if (esDoble) {
      const p3 = resolverPuesto(formulaOrig?.entretapa, rec.entretapa_ideal, rec.entretapa_gramaje, false);
      const p4 = resolverPuesto(formulaOrig?.onda_2, rec.onda2_ideal, rec.onda2_gramaje, false);
      if (p3) resultado.entretapa = p3;
      if (p4) resultado.onda_2 = p4;
    }

    if (esDual) {
      const pRef = resolverPuesto(formulaOrig?.onda_refuerzo, rec.onda_refuerzo_ideal, 0, false);
      if (pRef) resultado.onda_refuerzo = pRef;
    }

    const p5 = resolverPuesto(formulaOrig?.liner_int, rec.liner_int_ideal, rec.liner_int_gramaje, false);
    if (p5) resultado.liner_int = p5;

    return Object.keys(resultado).length > 0 ? resultado : null;
  };

  const aplicarFormulaReceta = (formulaId) => {
    const f = formulasClaveActual.find(x => String(x.id) === String(formulaId));
    if (!f) return;

    const nuevaSeleccion = {
      liner_ext: buscarBobinaEnStockPorToken(f.liner_ext, anchoReferencia),
      onda_1: buscarBobinaEnStockPorToken(f.onda_1, anchoReferencia),
      entretapa: f.es_doble_onda ? buscarBobinaEnStockPorToken(f.entretapa, anchoReferencia) : '',
      onda_2: f.es_doble_onda ? buscarBobinaEnStockPorToken(f.onda_2, anchoReferencia) : '',
      onda_refuerzo: f.es_dual_arch ? buscarBobinaEnStockPorToken(f.onda_refuerzo, anchoReferencia) : '',
      liner_int: buscarBobinaEnStockPorToken(f.liner_int, anchoReferencia)
    };

    const partes = [
      f.liner_ext,
      f.onda_1,
      f.entretapa,
      f.onda_2,
      f.onda_refuerzo ? `⚡${f.onda_refuerzo}` : '',
      f.liner_int
    ].filter(Boolean);

    setForzarDobleOndaManual(Boolean(f.es_doble_onda));
    setUsarDualArch(Boolean(f.es_dual_arch));
    setPortabobinasManual(nuevaSeleccion);
    setMotivoAlternativa(`Fórmula ${f.formula_tipo} (${f.clave}): ${partes.join(' / ')}`);
  };

  const clavesVisibles = claves.filter(c => {
    if (!esClaveCorrugadoraConversion(c.clave)) return false;
    if (!ocultarClavesVacias) return true;
    const tienePedidos = pedidos.some(p => p.clave_material === c.clave);
    const estaActiva = c.clave === claveSeleccionada || clavesCompatiblesExtra.includes(c.clave);
    return tienePedidos || estaActiva;
  });

  const programasActivos = programas
    .filter(p => p.estado === 'En Proceso' || p.estado === 'Programada')
    .sort((a, b) => {
      if (a.estado === 'En Proceso' && b.estado !== 'En Proceso') return -1;
      if (b.estado === 'En Proceso' && a.estado !== 'En Proceso') return 1;
      return (a.prioridad_secuencia || 999) - (b.prioridad_secuencia || 999) || a.id - b.id;
    });

  const calcularCumplimientoCola = (pista) => {
    const numOrden = Number(pista?.numero_orden);
    if (!numOrden) return null;

    const ord = pedidos.find(x => Number(x.numero_orden) === numOrden);
    const requerida = Number(
      ord?.planchas_originales ||
      ord?.planchas_necesarias ||
      pista?.planchas_necesarias ||
      pista?.planchas_requeridas ||
      0
    );

    const planchasTirada = Number(pista?.planchas_tirada) || 0;

    // Suma todas las planchas de esta OP en toda la cola activa
    const planchasEnCola = programasActivos.reduce((acc, prog) => {
      const sumaProg = (prog.pistas_detalle || []).reduce((s, p) => {
        return Number(p?.numero_orden) === numOrden ? s + (Number(p?.planchas_tirada) || 0) : s;
      }, 0);
      return acc + sumaProg;
    }, 0);

    if (requerida > 0) {
      const pctCola = Math.round((planchasEnCola / requerida) * 100);
      const pctTirada = Math.round((planchasTirada / requerida) * 100);
      return { pct: pctCola, pctTirada, planchasEnCola, requerida };
    }

    if (Number(pista?.cumplimiento_pct) > 0) {
      const pct = Math.round(Number(pista.cumplimiento_pct));
      return { pct, pctTirada: pct, planchasEnCola, requerida: 0 };
    }

    return null;
  };

  const toggleClaveSeleccionada = (clave) => {
    setForzarOrdenId('');
    setPropuestasIA([]);
    setPlanCompleto(null);
    setTramosPlanAprobados([]);

    if (claveSeleccionada === clave) {
      if (clavesCompatiblesExtra.length > 0) {
        const [nuevaPrincipal, ...resto] = clavesCompatiblesExtra;
        setClaveSeleccionada(nuevaPrincipal);
        setClavesCompatiblesExtra(resto);
      }
      return;
    }

    if (clavesCompatiblesExtra.includes(clave)) {
      setClavesCompatiblesExtra(prev => prev.filter(c => c !== clave));
    } else if (!claveSeleccionada) {
      setClaveSeleccionada(clave);
    } else {
      setClavesCompatiblesExtra(prev => [...prev, clave]);
    }
  };

  const toggleSeleccionOrdenIA = (numOrden) => {
    const num = Number(numOrden);
    setOrdenesSeleccionadasIA(prev =>
      prev.includes(num) ? prev.filter(id => id !== num) : [...prev, num]
    );
  };

  const darPorCumplidoPendiente = async (ord) => {
    const ok = window.confirm(
      `¿Dar por cumplida la orden #${ord.numero_orden} (${ord.cliente})?\n\nSe cerrará el saldo pendiente de ${ord.cantidad_pendiente} planchas y saldrá de la lista de Corrugadora.`
    );
    if (!ok) return;

    try {
      const res = await apiFetch(`/api/corrugadora/pendientes/${ord.numero_orden}/cerrar`, {
        method: 'PUT'
      });
      const data = await res.json();
      if (res.ok) {
        setOrdenesSeleccionadasIA(prev => prev.filter(id => id !== Number(ord.numero_orden)));
        cargarContexto();
      } else {
        alert(`❌ ${data.error}`);
      }
    } catch (e) {
      alert('❌ Error de conexión al cerrar el pendiente.');
    }
  };

  const imprimirDesdeProgramacion = (tiradasAImprimir) => {
    const lista = Array.isArray(tiradasAImprimir) ? tiradasAImprimir : [tiradasAImprimir];
    const enriquecidas = lista.map((prog) => {
      const claveNorm = String(prog.clave_material || '').trim().toUpperCase();
      const base = claveNorm.split(/\s+/)[0];
      const recetaEncontrada = claves.find((c) => c.clave === claveNorm) || claves.find((c) => c.clave === base) || null;
      const ondaDedu = deducirOndaPorClave(claveNorm, recetaEncontrada);
      const receta = recetaEncontrada
        ? { ...recetaEncontrada, onda: recetaEncontrada.onda || ondaDedu }
        : { clave: claveNorm, onda: ondaDedu, es_doble_onda: ondaDedu === 'CB' || ondaDedu === 'CE' };

      let portabobinas = prog.portabobinas_asignados;
      if (!portabobinas || Object.keys(portabobinas).length === 0) {
        portabobinas = resolverPortabobinasDesdeStock(prog.clave_material, receta, prog.ancho_bobina_mm);
      } else {
        const copia = {};
        Object.entries(portabobinas).forEach(([k, v]) => {
          const pap = papelesStock.find(p => p.codigo === v?.codigo);
          copia[k] = {
            ...v,
            fabricante: v?.fabricante || pap?.fabricante || pap?.proveedor || ''
          };
        });
        portabobinas = copia;
      }

      return { ...prog, receta, portabobinas_asignados: portabobinas };
    });

    imprimirOrdenesCorrugado(enriquecidas, papelesStock);
  };

  const handleAgregarAncho = async (e) => {
    e.preventDefault();
    const val = parseInt(nuevoAnchoInput, 10);
    if (!val) return;
    try {
      const res = await apiFetch('/api/corrugadora/anchos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ancho_mm: val })
      });
      if (res.ok) {
        setNuevoAnchoInput('');
        cargarContexto();
      }
    } catch (e) {}
  };

  const toggleAnchoBobina = async (id) => {
    try {
      await apiFetch(`/api/corrugadora/anchos/${id}/toggle`, { method: 'PUT' });
      cargarContexto();
    } catch (e) {}
  };

  // 🧠 EJECUTAR MOTOR DE OPTIMIZACIÓN IA (blindado contra eventos de clic)
  const ejecutarCerebroIA = async (ordenForzadaOverride, claveOverride, seleccionOverride) => {
    const esOrdenExplicita =
      typeof ordenForzadaOverride === 'string' ||
      typeof ordenForzadaOverride === 'number' ||
      ordenForzadaOverride === null;

    const ordenObjetivo = esOrdenExplicita ? ordenForzadaOverride : forzarOrdenId;
    const claveObj = typeof claveOverride === 'string' ? claveOverride : claveSeleccionada;
    const extrasObj = typeof claveOverride === 'string' ? [] : clavesCompatiblesExtra;
    const seleccionObj = Array.isArray(seleccionOverride)
      ? seleccionOverride
      : typeof claveOverride === 'string'
        ? []
        : ordenesSeleccionadasIA;

    setCalculandoIA(true);
    setModoVista('IA');
    try {
      const res = await apiFetch('/api/corrugadora/optimizar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clave_objetivo: claveObj,
          claves_compatibles: extrasObj,
          anchos_disponibles: anchosActivos,
          trim_maximo_pct: Number(trimMaxPct) || 5.5,
          demasia_planchas: Number(demasiaPlanchas) || 0,
          forzar_ancho_bobina: forzarAnchoBobina ? Number(forzarAnchoBobina) : null,
          forzar_orden_id: ordenObjetivo ? Number(ordenObjetivo) : null,
          ordenes_seleccionadas: seleccionObj
        })
      });
      const data = await res.json();
      if (res.ok) {
        const lista = data.propuestas || [];
        setPropuestasIA(lista);
        if (lista.length === 0) {
          alert(`⚠️ El motor evaluó ${data.total_candidatos ?? 0} orden(es) pero ninguna combinación entró en el Trim Máx (${trimMaxPct}%).\n\nRevisá: Bobinas activas, "Forzar Bobina" o "Incluir Orden #".`);
        }
      } else {
        alert(`❌ Error del servidor: ${data.error || 'No se pudo calcular'}`);
      }
    } catch (error) {
      alert('❌ Error al consultar el motor optimizador.');
    } finally {
      setCalculandoIA(false);
    }
  };

  // ⭐ Llama un pedido por número (incluso desde otra clave) y lo marca como PRIORIDAD del Cerebro IA
  const fijarOrdenPrioritaria = (ord, calcularAhora = true) => {
    if (!ord) return;
    const numStr = String(ord.numero_orden);
    const num = Number(ord.numero_orden);
    const enClaveActual =
      ord.clave_material === claveSeleccionada || clavesCompatiblesExtra.includes(ord.clave_material);

    setForzarOrdenId(numStr);
    setBusquedaPedido('');

    if (!enClaveActual && ord.clave_material) {
      setClaveSeleccionada(ord.clave_material);
      setClavesCompatiblesExtra([]);
      setOrdenesSeleccionadasIA([]);
      setPlanCompleto(null);
      setTramosPlanAprobados([]);
      if (calcularAhora) ejecutarCerebroIA(numStr, ord.clave_material, []);
    } else {
      const nuevaSel =
        ordenesSeleccionadasIA.length > 0 && !ordenesSeleccionadasIA.includes(num)
          ? [num, ...ordenesSeleccionadasIA]
          : ordenesSeleccionadasIA;
      if (nuevaSel !== ordenesSeleccionadasIA) {
        setOrdenesSeleccionadasIA(nuevaSel);
      }
      if (calcularAhora) ejecutarCerebroIA(numStr, undefined, nuevaSel);
    }
  };

  const llevarPropuestaAMesaManual = (prop) => {
    setEditandoProgramaId(null);
    setBobinaManual(prop.ancho_bobina_mm);
    setMetrosManuales(prop.metros_lineales);
    const pistasMapeadas = [];
    (prop.pistas || []).forEach((p) => {
      const ordFull = pedidos.find(x => Number(x.numero_orden) === Number(p.numero_orden)) || p;
      const salTot = Number(p.salidas) || 1;
      const tirasDobles = Number(p.tiras_dobles_reproceso) || (p.reproceso_x2 ? 1 : 0);
      if (tirasDobles > 0 && salTot >= tirasDobles * 2) {
        const simples = salTot - tirasDobles * 2;
        if (simples > 0) pistasMapeadas.push({ orden: ordFull, salidas: simples, reproceso_x2: false });
        pistasMapeadas.push({ orden: ordFull, salidas: tirasDobles, reproceso_x2: true });
      } else {
        pistasMapeadas.push({ orden: ordFull, salidas: salTot, reproceso_x2: false });
      }
    });
    setPistasManuales(pistasMapeadas);
    setModoVista('MANUAL');
  };

  const editarProgramaEnMesa = (prog) => {
    setEditandoProgramaId(prog.id);
    setBobinaManual(Number(prog.ancho_bobina_mm) || 2050);
    setMetrosManuales(Number(prog.metros_lineales) || 500);
    const pistasMapeadas = [];
    (prog.pistas_detalle || []).forEach((p) => {
      const ordFull = pedidos.find(x => Number(x.numero_orden) === Number(p.numero_orden)) || p;
      const salTot = Number(p.salidas) || 1;
      const tirasDobles = Number(p.tiras_dobles_reproceso) || (p.reproceso_x2 ? 1 : 0);
      if (tirasDobles > 0 && salTot >= tirasDobles * 2) {
        const simples = salTot - tirasDobles * 2;
        if (simples > 0) pistasMapeadas.push({ orden: ordFull, salidas: simples, reproceso_x2: false });
        pistasMapeadas.push({ orden: ordFull, salidas: tirasDobles, reproceso_x2: true });
      } else {
        pistasMapeadas.push({ orden: ordFull, salidas: salTot, reproceso_x2: false });
      }
    });
    setPistasManuales(pistasMapeadas);
    setUsarPapelAlternativo(Boolean(prog.es_alternativa_manual));
    setMotivoAlternativa(prog.motivo_alternativa || '');
    setModoVista('MANUAL');
  };

  const agregarOrdenAMesaManual = (ord) => {
    const vecesYaEnMesa = pistasManuales.filter(p => Number(p.orden.numero_orden) === Number(ord.numero_orden)).length;
    if (vecesYaEnMesa >= 2) return;
    setPistasManuales([...pistasManuales, { orden: ord, salidas: 1, reproceso_x2: vecesYaEnMesa === 1 }]);
    setModoVista('MANUAL');
  };

  const cambiarSalidasManual = (idx, delta) => {
    const copia = [...pistasManuales];
    const nueva = Math.max(1, Math.min(5, copia[idx].salidas + delta));
    copia[idx].salidas = nueva;
    setPistasManuales(copia);
  };

  const toggleReprocesoManual = (idx) => {
    const copia = [...pistasManuales];
    copia[idx] = { ...copia[idx], reproceso_x2: !copia[idx].reproceso_x2 };
    setPistasManuales(copia);
  };

  const quitarPistaManual = (idx) => {
    setPistasManuales(pistasManuales.filter((_, i) => i !== idx));
  };

  const moverEnCola = async (index, direccion) => {
    const lista = [...programasActivos];
    const destino = index + direccion;
    if (destino < 0 || destino >= lista.length) return;
    if (lista[index].estado === 'En Proceso' || lista[destino].estado === 'En Proceso') return;

    const [item] = lista.splice(index, 1);
    lista.splice(destino, 0, item);

    try {
      await apiFetch('/api/corrugadora/programas/reordenar', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ordenIds: lista.map(p => p.id) })
      });
      cargarContexto();
    } catch (e) {}
  };

  const eliminarPrograma = async (prog) => {
    if (!window.confirm(`🗑️ ¿Quitar la tirada ${prog.codigo_tirada} de la cola de Corrugadora?`)) return;
    try {
      await apiFetch(`/api/corrugadora/programas/${prog.id}`, { method: 'DELETE' });
      cargarContexto();
    } catch (e) {}
  };

  const getFactorReproceso = (pm) => (pm?.reproceso_x2 ? 2 : 1);
  const anchoOcupadoManual = pistasManuales.reduce(
    (acc, p) => acc + (Number(p.orden.ancho_mm) || 0) * p.salidas * getFactorReproceso(p),
    0
  );
  const salidasSlitterManual = pistasManuales.reduce((acc, p) => acc + Number(p.salidas || 0), 0);
  const planchasPorCorteManual = pistasManuales.reduce(
    (acc, p) => acc + Number(p.salidas || 0) * getFactorReproceso(p),
    0
  );
  const trimManualMm = Number(bobinaManual) - anchoOcupadoManual;
  const trimManualPct = Number(bobinaManual) > 0 ? Number(((trimManualMm / Number(bobinaManual)) * 100).toFixed(2)) : 0;

  // Consolida filas de Mesa Manual por numero_orden (ej: 3 simples + 1 doble Reproceso ×2 = 5 planchas, 4 salidas Slitter)
  const consolidarPistasManualesParaEnvio = () => {
    const mapa = new Map();
    pistasManuales.forEach((pm) => {
      const numOrd = Number(pm.orden.numero_orden);
      const mult = pm.reproceso_x2 ? 2 : 1;
      const salSlitter = Number(pm.salidas) || 1;
      const planchasEquiv = salSlitter * mult;
      const tirasDobles = pm.reproceso_x2 ? salSlitter : 0;
      const req = Number(pm.orden.planchas_originales || pm.orden.planchas_necesarias || pm.orden.cantidad_pendiente || 0);

      if (mapa.has(numOrd)) {
        const prev = mapa.get(numOrd);
        prev.salidas += planchasEquiv;
        prev.salidas_slitter += salSlitter;
        prev.tiras_dobles_reproceso += tirasDobles;
        prev.reproceso_x2 = prev.reproceso_x2 || Boolean(pm.reproceso_x2);
      } else {
        mapa.set(numOrd, {
          numero_orden: pm.orden.numero_orden,
          cliente: pm.orden.cliente,
          producto_descripcion: pm.orden.producto_descripcion || '',
          codigo_producto: pm.orden.codigo_producto || '',
          trazados: pm.orden.trazados || '',
          ancho_mm: Number(pm.orden.ancho_mm) || 0,
          largo_mm: Number(pm.orden.largo_mm) || 0,
          salidas: planchasEquiv,
          salidas_slitter: salSlitter,
          tiras_dobles_reproceso: tirasDobles,
          reproceso_x2: Boolean(pm.reproceso_x2),
          planchas_necesarias: req
        });
      }
    });

    return Array.from(mapa.values()).map((item) => {
      const planchasT = Math.floor((metrosManuales * 1000) / (item.largo_mm || 1000)) * item.salidas;
      return {
        ...item,
        ancho_ocupado_mm: item.ancho_mm * item.salidas,
        ancho_tira_reproceso_mm: item.reproceso_x2 ? item.ancho_mm * 2 : 0,
        planchas_tirada: planchasT,
        cumplimiento_pct: item.planchas_necesarias > 0 ? Math.round((planchasT / item.planchas_necesarias) * 100) : 0
      };
    });
  };

  const obtenerFactorOndaFront = (ondaStr, puesto) => {
    const o = String(ondaStr || 'C').trim().toUpperCase();
    if (o === 'E') return 1.27;
    if (o === 'B') return 1.36;
    if (o === 'CE') {
      return (puesto === 'onda_2' || puesto === 'onda_refuerzo') ? 1.27 : 1.42;
    }
    if (o === 'CB' || o === 'BC') {
      return (puesto === 'onda_2' || puesto === 'onda_refuerzo') ? 1.36 : 1.42;
    }
    return 1.42;
  };

  const analisisStockManual = (() => {
    const claveRef = pistasManuales[0]?.orden?.clave_material || claveSeleccionada || '';
    const claveNorm = String(claveRef).trim().toUpperCase();
    const base = claveNorm.split(/\s+/)[0];
    const rec = claves.find(c => c.clave === claveNorm) || claves.find(c => c.clave === base) || infoClaveActual;
    const ondaTipo = deducirOndaPorClave(claveNorm, rec);

    // 1. Portabobinas que se usarán (manuales o resueltos desde stock)
    let puestosObj = {};
    if (usarPapelAlternativo) {
      ['liner_ext', 'onda_1', 'entretapa', 'onda_2', 'onda_refuerzo', 'liner_int'].forEach((k) => {
        if (portabobinasManual[k]) {
          const pap = papelesStock.find(p => p.codigo === portabobinasManual[k]) || catalogoPapeles.find(p => p.codigo === portabobinasManual[k]);
          if (pap) puestosObj[k] = formatearPapelAsignado(pap);
        }
      });
    } else if (claveRef) {
      puestosObj = resolverPortabobinasDesdeStock(claveRef, rec, bobinaManual) || {};
    }

    // 2. Stock ya comprometido en otras tiradas activas de la Cola (SOLO del mismo ancho de bobina)
    const anchoActualMm = Number(bobinaManual) || 0;
    const comprometidoPorCodigo = {};
    programasActivos.forEach((prog) => {
      if (editandoProgramaId && Number(prog.id) === Number(editandoProgramaId)) return;
      if (anchoActualMm > 0 && Number(prog.ancho_bobina_mm) !== anchoActualMm) return;
      const asign = prog.portabobinas_asignados;
      if (!asign) return;
      const anchoM = (Number(prog.ancho_bobina_mm) || 0) / 1000;
      const mts = Number(prog.metros_lineales) || 0;
      const oProg = deducirOndaPorClave(prog.clave_material);

      Object.entries(asign).forEach(([puesto, info]) => {
        if (!info?.codigo) return;
        const esOnda = puesto === 'onda_1' || puesto === 'onda_2' || puesto === 'onda_refuerzo';
        const factor = esOnda ? obtenerFactorOndaFront(oProg, puesto) : 1;
        const gr = Number(info.gramaje) || 125;
        const kg = anchoM * mts * (gr / 1000) * factor;
        comprometidoPorCodigo[info.codigo] = (comprometidoPorCodigo[info.codigo] || 0) + kg;
      });
    });

    // 3. Consumo de esta corrida agrupado por código de papel (por si 2 puestos usan el mismo papel)
    const anchoM = anchoActualMm / 1000;
    const mts = Number(metrosManuales) || 0;
    const kgPorMetroCodigo = {};
    const detallePuestos = [];
    let consumoTotalKg = 0;

    Object.entries(puestosObj).forEach(([puesto, info]) => {
      if (!info?.codigo) return;
      const esOnda = puesto === 'onda_1' || puesto === 'onda_2' || puesto === 'onda_refuerzo';
      const factor = esOnda ? obtenerFactorOndaFront(ondaTipo, puesto) : 1;
      const gr = Number(info.gramaje) || 125;
      const kgPorMetro = anchoM * (gr / 1000) * factor;
      const kgPuesto = kgPorMetro * mts;
      consumoTotalKg += kgPuesto;
      kgPorMetroCodigo[info.codigo] = (kgPorMetroCodigo[info.codigo] || 0) + kgPorMetro;
      detallePuestos.push({ puesto, codigo: info.codigo, gramaje: gr, factor, kg: Math.round(kgPuesto) });
    });

    // 4. Evaluar tope máximo de metros y faltantes (EXACTO por Código + Ancho mm)
    let maxMetros = Infinity;
    let papelLimitante = null;
    const faltantes = [];

    Object.entries(kgPorMetroCodigo).forEach(([codigo, kgXM]) => {
      if (kgXM <= 0) return;
      const stockTotal = papelesStock
        .filter(p => p.codigo === codigo && (!anchoActualMm || Number(p.ancho_mm) === anchoActualMm))
        .reduce((acc, p) => acc + (Number(p.stock_kg) || 0), 0);
      const disponible = Math.max(0, stockTotal - (comprometidoPorCodigo[codigo] || 0));
      const requerido = kgXM * mts;
      const topeMts = Math.floor(disponible / kgXM);

      if (topeMts < maxMetros) {
        maxMetros = topeMts;
        papelLimitante = { codigo: `${codigo} [${anchoActualMm}mm]`, disponible: Math.round(disponible), topeMts };
      }
      if (requerido > disponible + 0.5) {
        faltantes.push({
          codigo: `${codigo} [${anchoActualMm}mm]`,
          disponible: Math.round(disponible),
          requerido: Math.round(requerido),
          faltanKg: Math.ceil(requerido - disponible)
        });
      }
    });

    return {
      ondaTipo,
      consumoTotalKg: Math.round(consumoTotalKg),
      maxMetros: Number.isFinite(maxMetros) ? maxMetros : null,
      papelLimitante,
      faltantes,
      detallePuestos
    };
  })();

  const renderOpcionesPortabobina = (puesto) => {
    const esPuestoOnda = puesto === 'onda_1' || puesto === 'onda_2' || puesto === 'onda_refuerzo';
    const anchoObjetivo = anchoReferencia;

    // 1. Filtrar por ancho forzado/manual (si hay uno elegido) o por formatos activos (si dice "Todas las activas")
    const filtrados = papelesStock.filter((p) => {
      if (!soloAnchoActual) return true;
      const anchoPap = Number(p.ancho_mm) || 0;
      if (anchoPap === 0 || Number(p.stock_kg) <= 0) return true;
      if (anchoObjetivo > 0) return anchoPap === anchoObjetivo;
      return anchosActivos.includes(anchoPap);
    });

    const esPapelOnda = (p) => {
      const txt = `${p.codigo || ''} ${p.tipo_papel || ''} ${p.nombre || ''}`.toUpperCase();
      return /^(O|OE|ON|S)\d/.test(p.codigo || '') || txt.includes('ONDA') || txt.includes('SEMIQUIM') || txt.includes('MEDIUM');
    };

    const enTransito = filtrados.filter((p) => Number(p.stock_kg) <= 0);
    const conStock = filtrados.filter((p) => Number(p.stock_kg) > 0);

    const recomendados = conStock
      .filter((p) => (esPuestoOnda ? esPapelOnda(p) : !esPapelOnda(p)))
      .sort((a, b) => (Number(b.stock_kg) || 0) - (Number(a.stock_kg) || 0));

    const otros = conStock
      .filter((p) => (esPuestoOnda ? !esPapelOnda(p) : esPapelOnda(p)))
      .sort((a, b) => (Number(b.stock_kg) || 0) - (Number(a.stock_kg) || 0));

    const fmt = (p) =>
      `${p.codigo} · [${p.ancho_mm || '?'}mm] ${p.gramaje || 0}g · ${Math.round(Number(p.stock_kg) || 0).toLocaleString('es-AR')} kg — ${p.nombre || ''}`;

    return (
      <>
        <option value="">-- Ideal de clave --</option>
        {recomendados.length > 0 && (
          <optgroup label={`⭐ ${esPuestoOnda ? 'Ondas / Semiquímicos' : 'Liners / Blancos / Kraft'} (${recomendados.length})`}>
            {recomendados.map((p, idx) => (
              <option key={`rec-${p.codigo}-${p.ancho_mm}-${idx}`} value={p.codigo}>{fmt(p)}</option>
            ))}
          </optgroup>
        )}
        {otros.length > 0 && (
          <optgroup label={`📦 Otros papeles con stock (${otros.length})`}>
            {otros.map((p, idx) => (
              <option key={`otr-${p.codigo}-${p.ancho_mm}-${idx}`} value={p.codigo}>{fmt(p)}</option>
            ))}
          </optgroup>
        )}
        {enTransito.length > 0 && (
          <optgroup label={`🚚 En tránsito / Sin stock (${enTransito.length})`}>
            {enTransito.map((p, idx) => (
              <option key={`tra-${p.codigo}-${p.ancho_mm}-${idx}`} value={p.codigo}>{fmt(p)}</option>
            ))}
          </optgroup>
        )}
      </>
    );
  };

  const aprobarTirada = async (datosTirada, mantenerPapeles = false) => {
    const claveFinal = datosTirada.clave_material || datosTirada.pistas?.[0]?.clave_material || claveSeleccionada || '';
    const payloadBase = { ...datosTirada, clave_material: claveFinal };

    let portabobinasPayload = null;
    let papelFinal = `IDEAL (${claveFinal}): ${infoClaveActual?.liner_ext_ideal || 'Estándar'}`;

    if (usarPapelAlternativo) {
      const buscarPapel = (cod) => papelesStock.find(p => p.codigo === cod) || catalogoPapeles.find(p => p.codigo === cod) || null;
      const seleccionados = {};
      ['liner_ext', 'onda_1', 'entretapa', 'onda_2', 'onda_refuerzo', 'liner_int'].forEach((k) => {
        if (portabobinasManual[k]) {
          const obj = buscarPapel(portabobinasManual[k]);
          seleccionados[k] = obj
            ? formatearPapelAsignado(obj)
            : { codigo: portabobinasManual[k], nombre: portabobinasManual[k], gramaje: 0, fabricante: '' };
        }
      });

      if (Object.keys(seleccionados).length === 0) {
        alert('⚠️ Elegí al menos un papel real en los desplegables de Portabobinas o destildá "Usar Papel Alternativo".');
        return false;
      }

      portabobinasPayload = seleccionados;
      papelFinal = Object.entries(seleccionados)
        .map(([k, v]) => `${k.toUpperCase()}: ${v.codigo} (${v.gramaje}g)`)
        .join(' | ');
    } else {
      portabobinasPayload = resolverPortabobinasDesdeStock(claveFinal, null, payloadBase.ancho_bobina_mm);
      if (portabobinasPayload) {
        papelFinal = Object.values(portabobinasPayload).map(v => v.codigo).join(' - ');
      }
    }

    const esEdicion = Boolean(editandoProgramaId && modoVista === 'MANUAL');
    const confirmar = window.confirm(
      `${esEdicion ? '💾 ¿Guardar cambio de combinación en esta tirada?' : '🚀 ¿Confirmás programar esta tirada en Corrugadora?'}\n\n` +
      `• Bobina Madre: ${payloadBase.ancho_bobina_mm} mm\n` +
      `• Trim / Refile: ${payloadBase.trim_mm} mm (${payloadBase.trim_porcentaje}%)\n` +
      `• Corrida: ${payloadBase.metros_lineales} metros lineales\n` +
      `• Papel: ${papelFinal}`
    );
    if (!confirmar) return false;

    try {
      const url = esEdicion ? `/api/corrugadora/programas/${editandoProgramaId}` : '/api/corrugadora/aprobar-tirada';
      const method = esEdicion ? 'PUT' : 'POST';

      const res = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payloadBase,
          papel_utilizado: papelFinal,
          es_alternativa_manual: payloadBase.es_alternativa_manual ?? usarPapelAlternativo,
          motivo_alternativa: payloadBase.motivo_alternativa ?? motivoAlternativa,
          habilitar_en_conversion: habilitarConversionAlAprobar,
          portabobinas_asignados: portabobinasPayload
        })
      });
      const data = await res.json();
       if (res.ok) {
        alert(`✅ ${data.mensaje}`);
        setEditandoProgramaId(null);
        cargarContexto();
        return true;
      }else {
        alert(`❌ Error: ${data.error}`);
        return false;
      }
    } catch (error) {
      alert('❌ Error de conexión con el servidor.');
      return false;
    }
  };

  const esCodigoPapelOficial = (valor) => {
    if (!valor) return false;
    const v = String(valor).trim().toUpperCase();
    const todasFuentes = [...(catalogoPapeles || []), ...(papelesStock || [])];
    return todasFuentes.some((p) => String(p.codigo || '').trim().toUpperCase() === v);
  };

  const guardarMatrizClave = async (e) => {
    e.preventDefault();
    if (!claveEditando) return;

    const ondaActualEdit = String(
      claveEditando.onda || deducirOndaPorClave(claveEditando.clave, claveEditando)
    ).toUpperCase();
    const esSF = ondaActualEdit === 'SF';
    const esDoble = ondaActualEdit === 'CB' || ondaActualEdit === 'CE';
    const esDual = Boolean(claveEditando.es_dual_arch);

    const capasRequeridas = [
      ...(!esSF ? [{ campo: 'liner_ext_ideal', label: '1. Liner Exterior Ideal' }] : []),
      { campo: 'medium_ideal', label: `${esSF ? '1' : '2'}. Onda 1 / Medium Ideal` },
      ...(!esDoble && esDual
        ? [{ campo: 'onda_refuerzo_ideal', label: `${esSF ? '2' : '3'}. Refuerzo Onda 1 (Dual Arch)` }]
        : []),
      ...(esDoble
        ? [
            { campo: 'entretapa_ideal', label: '3. Entretapa Ideal' },
            { campo: 'onda2_ideal', label: '4. Onda 2 Ideal' },
            ...(esDual
              ? [{ campo: 'onda_refuerzo_ideal', label: '5. Refuerzo Onda 2 (Dual Arch)' }]
              : [])
          ]
        : []),
      {
        campo: 'liner_int_ideal',
        label: `${esDoble ? (esDual ? '6' : '5') : esSF ? (esDual ? '3' : '2') : (esDual ? '4' : '3')}. Liner Interior Ideal`
      }
    ];

    const errores = [];
    for (const c of capasRequeridas) {
      const val = claveEditando[c.campo];
      if (!val || !String(val).trim()) {
        errores.push(`• ${c.label}: falta seleccionar un papel.`);
      } else if (!esCodigoPapelOficial(val)) {
        errores.push(`• ${c.label}: "${val}" es genérico (reemplazalo por un código oficial).`);
      }
    }

    if (errores.length > 0) {
      alert(
        `🚫 BLOQUEADO — No se puede guardar ${claveEditando.clave} con datos incompletos o genéricos:\n\n` +
        errores.join('\n')
      );
      return;
    }

    const payloadLimpio = {
      ...claveEditando,
      onda: ondaActualEdit,
      es_doble_onda: esDoble,
      es_dual_arch: esDual,
      liner_ext_ideal: esSF ? '' : claveEditando.liner_ext_ideal,
      entretapa_ideal: esDoble ? claveEditando.entretapa_ideal : '',
      onda2_ideal: esDoble ? claveEditando.onda2_ideal : '',
      onda_refuerzo_ideal: esDual ? claveEditando.onda_refuerzo_ideal : ''
    };

    try {
      const res = await apiFetch(`/api/corrugadora/claves/${encodeURIComponent(claveEditando.clave)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payloadLimpio)
      });
      if (res.ok) {
        alert(`✅ Clave ${claveEditando.clave} guardada 100% con códigos oficiales.`);
        setClaveEditando(null);
        setAltDraft({ liner_ext: '', onda_1: '', entretapa: '', onda_2: '', onda_refuerzo: '', liner_int: '' });
        cargarContexto();
      } else {
        const data = await res.json().catch(() => ({}));
        alert(`❌ Error al guardar: ${data.error || 'No se pudo actualizar la clave'}`);
      }
    } catch (err) {
      alert('❌ Error de conexión al guardar la clave.');
    }
  };

  const obtenerGramajePapel = (valor) => {
    if (!valor) return 0;
    const v = String(valor).trim().toUpperCase();
    const todasFuentes = [...(catalogoPapeles || []), ...(papelesStock || [])];
    const match = todasFuentes.find(
      (c) =>
        String(c.codigo || '').trim().toUpperCase() === v ||
        `${c.codigo} · ${c.gramaje}g`.toUpperCase() === v
    );
    if (match && Number(match.gramaje) > 0) return Number(match.gramaje);
    const numMatch = v.match(/(\d{2,3})\s*G/i);
    return numMatch ? Number(numMatch[1]) : 0;
  };

  const calcularResumenGramajeClave = (claveObj) => {
    if (!claveObj) return { total: 0, detalle: [] };
    const onda = deducirOndaPorClave(claveObj.clave, claveObj);
    const esSF = onda === 'SF';
    const esDoble = onda === 'CB' || onda === 'CE';

    const factorOnda1 = onda === 'B' ? 1.36 : onda === 'E' ? 1.27 : 1.42;
    const factorOnda2 = onda === 'CE' ? 1.27 : 1.36;

    const capas = [
      ...(!esSF ? [{ nombre: 'Liner Ext', val: claveObj.liner_ext_ideal, factor: 1 }] : []),
      { nombre: 'Onda 1', val: claveObj.medium_ideal, factor: factorOnda1 }
    ];

    if (esDoble) {
      capas.push({ nombre: 'Entretapa', val: claveObj.entretapa_ideal, factor: 1 });
      capas.push({ nombre: 'Onda 2', val: claveObj.onda2_ideal, factor: factorOnda2 });
    }
    if (claveObj.es_dual_arch) {
      capas.push({
        nombre: 'Dual Arch',
        val: claveObj.onda_refuerzo_ideal,
        factor: esDoble ? factorOnda2 : factorOnda1
      });
    }
    capas.push({ nombre: 'Liner Int', val: claveObj.liner_int_ideal, factor: 1 });

    let total = 0;
    const detalle = capas
      .filter((c) => c.val)
      .map((c) => {
        const g = obtenerGramajePapel(c.val);
        const efectivo = Math.round(g * c.factor);
        total += efectivo;
        return { ...c, gramaje: g, efectivo };
      });

    return { total, detalle };
  };

  const pedidosFiltradosClave = pedidos.filter(p => {
    if (!esClaveCorrugadoraConversion(p.clave_material)) return false;
    if (!claveSeleccionada) return true;
    return p.clave_material === claveSeleccionada || clavesCompatiblesExtra.includes(p.clave_material);
  });

  // Filtra por búsqueda rápida y sube la ⭐ Orden Prioritaria siempre al primer lugar
  const pedidosMostradosClave = (() => {
    const q = busquedaPedido.trim().toLowerCase();
    const numPrior = forzarOrdenId ? Number(forzarOrdenId) : null;
    const base = q
      ? pedidosFiltradosClave.filter(ord =>
          String(ord.numero_orden).includes(q) ||
          String(ord.cliente || '').toLowerCase().includes(q) ||
          String(ord.producto_descripcion || '').toLowerCase().includes(q)
        )
      : pedidosFiltradosClave;

    return [...base].sort((a, b) => {
      if (numPrior) {
        if (Number(a.numero_orden) === numPrior) return -1;
        if (Number(b.numero_orden) === numPrior) return 1;
      }
      return 0;
    });
  })();

  // Si buscó un # de pedido que pertenece a otra clave T*, lo encuentra igual para saltar en 1 clic
  const coincidenciasOtraClave = (() => {
    const q = busquedaPedido.trim().toLowerCase();
    if (!q || pedidosMostradosClave.length > 0) return [];
    return pedidos
      .filter(p => esClaveCorrugadoraConversion(p.clave_material))
      .filter(p => String(p.numero_orden).includes(q) || String(p.cliente || '').toLowerCase().includes(q))
      .slice(0, 5);
  })();

  const armarPlanCompleto = async () => {
    const numPrior = forzarOrdenId ? Number(forzarOrdenId) : null;
    const idsElegidos = new Set(ordenesSeleccionadasIA.map(Number));
    if (numPrior && pedidosFiltradosClave.some(o => Number(o.numero_orden) === numPrior)) {
      idsElegidos.add(numPrior);
    }

    const elegidas = pedidosFiltradosClave
      .filter(o => idsElegidos.has(Number(o.numero_orden)))
      .map(o => ({
        ...o,
        planchas_necesarias: Number(o.cantidad_pendiente) || Number(o.planchas_necesarias) || 0,
        cantidad_cajas: Number(o.cantidad_pendiente) || Number(o.planchas_originales) || 0
      }));

    if (elegidas.length === 0) {
      alert('⚠️ Tildá al menos un pedido (o marcá uno como ⭐ Prioridad) para armar el Plan Completo.');
      return;
    }

    const candidatasFuturas = pedidosFiltradosClave
      .filter(o => !idsElegidos.has(Number(o.numero_orden)))
      .map(o => ({
        ...o,
        planchas_necesarias: Number(o.cantidad_pendiente) || Number(o.planchas_necesarias) || 0,
        cantidad_cajas: Number(o.cantidad_pendiente) || Number(o.planchas_originales) || 0
      }));

    setCalculandoPlan(true);
    setModoVista('IA');
    try {
      const bobinasEnvio = forzarAnchoBobina ? [Number(forzarAnchoBobina)] : anchosActivos;
      const gramajeEst = calcularResumenGramajeClave(infoClaveActual).total || Number(infoClaveActual?.gramaje_total_teorico) || 420;
      const res = await apiFetch('/api/corrugadora/plan-completo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ordenes: elegidas,
          ordenes_futuras: candidatasFuturas,
          orden_prioritaria_id: numPrior,
          bobinas: bobinasEnvio,
          trim_maximo_pct: Number(trimMaxPct) || 5.5,
          demasia_planchas: Number(demasiaPlanchas) || 0,
          gramaje_m2: gramajeEst
        })
      });
      const data = await res.json();
      if (res.ok) {
        setPlanCompleto(data);
        setTramosPlanAprobados([]);
      } else {
        alert('❌ ' + (data.error || 'No se pudo armar el plan completo'));
      }
    } catch (e) {
      alert('❌ Error de conexión armando plan completo');
    } finally {
      setCalculandoPlan(false);
    }
  };

  const colorTrim = (pct) => {
    if (pct < 0) return '#dc2626';
    if (pct <= 2.5) return '#059669';
    if (pct <= 4.5) return '#d97706';
    return '#dc2626';
  };

  const formatearFechaCorta = (fechaRaw) => {
    if (!fechaRaw) return '';
    const txt = String(fechaRaw).trim();
    const mISO = txt.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (mISO) return `${mISO[3]}/${mISO[2]}/${mISO[1]}`;
    const mDMY = txt.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
    if (mDMY) {
      const d = mDMY[1].padStart(2, '0');
      const m = mDMY[2].padStart(2, '0');
      const a = mDMY[3].length === 2 ? `20${mDMY[3]}` : mDMY[3];
      return `${d}/${m}/${a}`;
    }
    return txt;
  };

  const etiquetaHorizonte = (nivel) => {
    if (nivel === 1) return { texto: '🔥 Esta Sem.', bg: '#ffedd5', color: '#9a3412', border: '#fb923c' };
    if (nivel === 2) return { texto: '📅 Sem. Próx.', bg: '#e0e7ff', color: '#3730a3', border: '#818cf8' };
    return { texto: '🗓️ 3ra Sem.', bg: '#fae8ff', color: '#86198f', border: '#d946ef' };
  };

  const anchoModalTransito = anchoReferencia || bobinaManual;

  return (
    <div style={{ padding: '1.2rem 1.5rem', maxWidth: '1480px', margin: '0 auto', fontFamily: 'sans-serif', boxSizing: 'border-box' }}>

      {/* CABECERA DEDICADA CORRUGADORA */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.2rem', borderBottom: '3px solid #7c3aed', paddingBottom: '10px', flexWrap: 'wrap', gap: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ fontSize: '2.4rem' }}>🧠</span>
          <div>
            <h2 style={{ margin: 0, color: '#4c1d95', fontSize: '1.8rem' }}>Cerebro de Programación — Línea Corrugadora</h2>
            <small style={{ color: '#64748b', fontWeight: 'bold' }}>
              Optimización de Anchos de Bobina, Trim Ideal, Claves de Conversión (T*) y Cola en Vivo
              {origenPedidos && ` · Origen cola: ${origenPedidos}`}
            </small>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setModoVista('IA')}
            style={{
              padding: '9px 14px', borderRadius: '8px', border: '2px solid #7c3aed',
              backgroundColor: modoVista === 'IA' ? '#7c3aed' : '#fff',
              color: modoVista === 'IA' ? '#fff' : '#7c3aed', fontWeight: 'bold', cursor: 'pointer'
            }}
          >
            🤖 Sugerencias IA
          </button>

          <button
            type="button"
            onClick={() => setModoVista('MANUAL')}
            style={{
              padding: '9px 14px', borderRadius: '8px', border: '2px solid #0284c7',
              backgroundColor: modoVista === 'MANUAL' ? '#0284c7' : '#fff',
              color: modoVista === 'MANUAL' ? '#fff' : '#0284c7', fontWeight: 'bold', cursor: 'pointer'
            }}
          >
            🛠️ Mesa Manual ({pistasManuales.length})
          </button>

          <button
            type="button"
            onClick={() => setModoVista('COLA')}
            style={{
              padding: '9px 14px', borderRadius: '8px', border: '2px solid #16a34a',
              backgroundColor: modoVista === 'COLA' ? '#16a34a' : '#fff',
              color: modoVista === 'COLA' ? '#fff' : '#15803d', fontWeight: 'bold', cursor: 'pointer'
            }}
          >
            📋 Cola Corrugadora ({programasActivos.length})
          </button>

          <button
            type="button"
            onClick={() => {
              setClaveEditando(infoClaveActual || clavesVisibles[0] || null);
              setModoVista('MATRIZ_CLAVES');
            }}
            style={{
              padding: '9px 14px', borderRadius: '8px', border: '2px solid #d97706',
              backgroundColor: modoVista === 'MATRIZ_CLAVES' ? '#d97706' : '#fff',
              color: modoVista === 'MATRIZ_CLAVES' ? '#fff' : '#b45309', fontWeight: 'bold', cursor: 'pointer'
            }}
          >
            📜 Matriz Claves
          </button>

          <button
            type="button"
            onClick={() => setModalSyncAbierto(true)}
            style={{ padding: '9px 14px', borderRadius: '8px', backgroundColor: '#0f766e', color: '#fff', border: 'none', fontWeight: 'bold', cursor: 'pointer', fontSize: '0.86rem' }}
          >
            📦 Sincronizar Lote
          </button>

          <button
            type="button"
            onClick={() => setModalEntrenamientoAbierto(true)}
            style={{ padding: '9px 14px', borderRadius: '8px', backgroundColor: '#4c1d95', color: '#fff', border: 'none', fontWeight: 'bold', cursor: 'pointer', fontSize: '0.86rem' }}
          >
            🎓 Entrenar IA
          </button>

          {onIrAStock && (
            <button
              type="button"
              onClick={onIrAStock}
              style={{ padding: '9px 14px', borderRadius: '8px', border: '2px solid #0f766e', backgroundColor: '#f0fdfa', color: '#0f766e', fontWeight: 'bold', cursor: 'pointer' }}
            >
              🧻 Ver Stock Bobinas
            </button>
          )}
        </div>
      </div>

      {/* BARRA DE BOBINAS DISPONIBLES EN PAÑOL */}
      <div style={{ backgroundColor: '#fff', padding: '12px 16px', borderRadius: '10px', boxShadow: '0 2px 6px rgba(0,0,0,0.05)', marginBottom: '1.2rem', borderLeft: '5px solid #0f172a', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <strong style={{ fontSize: '0.88rem', color: '#0f172a' }}>🧻 Formatos de Bobina Activos:</strong>
          {anchos.map(a => (
            <button
              key={a.id}
              type="button"
              onClick={() => toggleAnchoBobina(a.id)}
              style={{
                padding: '5px 11px', borderRadius: '20px',
                border: a.activo ? '2px solid #0f172a' : '1px solid #cbd5e1',
                backgroundColor: a.activo ? '#0f172a' : '#f1f5f9',
                color: a.activo ? '#38bdf8' : '#64748b',
                fontWeight: 'bold', fontSize: '0.82rem', cursor: 'pointer'
              }}
            >
              {a.activo ? '✓ ' : ''}{a.ancho_mm} mm
            </button>
          ))}
        </div>

        <form onSubmit={handleAgregarAncho} style={{ display: 'flex', gap: '6px' }}>
          <input
            type="number" min="600" max="3200" placeholder="+ Ancho mm (ej. 2200)"
            value={nuevoAnchoInput} onChange={(e) => setNuevoAnchoInput(e.target.value)}
            style={{ width: '155px', padding: '6px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.84rem' }}
          />
          <button type="submit" style={{ padding: '6px 12px', backgroundColor: '#334155', color: '#fff', border: 'none', borderRadius: '6px', fontWeight: 'bold', fontSize: '0.82rem', cursor: 'pointer' }}>
            + Sumar Formato
          </button>
        </form>
      </div>

      {/* VISTA: COLA DE FABRICACIÓN EN VIVO (SECUENCIADOR + IMPRESIÓN A4) */}
      {modoVista === 'COLA' && (
        <div style={{ backgroundColor: '#fff', padding: '1.4rem', borderRadius: '10px', boxShadow: '0 4px 10px rgba(0,0,0,0.06)', borderTop: '5px solid #16a34a', marginBottom: '1.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
            <h3 style={{ margin: 0, color: '#15803d' }}>📋 Cola de Fabricación de Corrugadora (Vista en Vivo del Maquinista)</h3>
            <button
              type="button"
              onClick={() => imprimirDesdeProgramacion(programasActivos)}
              disabled={programasActivos.length === 0}
              style={{
                padding: '8px 14px', borderRadius: '8px', border: 'none',
                backgroundColor: programasActivos.length === 0 ? '#94a3b8' : '#0f172a',
                color: '#fff', fontWeight: 'bold', cursor: programasActivos.length === 0 ? 'not-allowed' : 'pointer'
              }}
            >
              🖨️ Imprimir Toda la Cola (A4)
            </button>
          </div>

          {programasActivos.length === 0 ? (
            <p style={{ color: '#64748b', textAlign: 'center', padding: '2rem' }}>No hay tiradas programadas todavía. Aprobá una desde Sugerencias IA o Mesa Manual.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {programasActivos.map((prog, idx) => (
                <div key={prog.id} style={{ border: prog.estado === 'En Proceso' ? '2px solid #16a34a' : '1px solid #cbd5e1', borderRadius: '8px', padding: '12px', backgroundColor: prog.estado === 'En Proceso' ? '#f0fdf4' : '#f8fafc', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span style={{ backgroundColor: prog.estado === 'En Proceso' ? '#16a34a' : '#334155', color: '#fff', padding: '2px 9px', borderRadius: '12px', fontWeight: 'bold', fontSize: '0.8rem' }}>
                        #{idx + 1} · {prog.estado}
                      </span>
                      <strong>{prog.codigo_tirada}</strong>
                      <span style={{ color: '#7c3aed', fontWeight: 'bold' }}>{prog.clave_material}</span>
                      <span>Bobina <strong>{prog.ancho_bobina_mm} mm</strong></span>
                      <span>Trim <strong>{prog.trim_mm} mm ({prog.trim_porcentaje}%)</strong></span>
                      <span>Corrida <strong>{prog.metros_lineales} mts</strong></span>
                    </div>
                    <div style={{ fontSize: '0.82rem', color: '#475569', marginTop: '4px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' }}>
                      {(prog.pistas_detalle || []).map((p, iP) => {
                        const cump = calcularCumplimientoCola(p);
                        const badgeStyle = !cump ? null
                          : cump.pct >= 105
                            ? { backgroundColor: '#fee2e2', color: '#991b1b', border: '1px solid #fca5a5' }
                            : cump.pct >= 100
                              ? { backgroundColor: '#dcfce7', color: '#166534', border: '1px solid #86efac' }
                              : { backgroundColor: '#fef9c3', color: '#854d0e', border: '1px solid #fde047' };

                        return (
                          <span key={`${p.numero_orden}-${iP}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            {iP > 0 && <strong style={{ color: '#94a3b8', marginRight: '2px' }}>+</strong>}
                            <span>
                              OP #{p.numero_orden} ({p.salidas}×{p.ancho_mm}mm · {p.planchas_tirada} pl.)
                              {p.reproceso_x2 && <strong style={{ color: '#b45309', marginLeft: '3px' }}>✂️×2</strong>}
                            </span>
                            {cump && (
                              <span
                                title={cump.requerida > 0
                                  ? `Esta tirada: ${p.planchas_tirada} pl. (${cump.pctTirada}%) · Total en cola: ${cump.planchasEnCola} / ${cump.requerida} pl.`
                                  : `Cumplimiento registrado: ${cump.pct}%`}
                                style={{
                                  ...badgeStyle,
                                  padding: '1px 6px',
                                  borderRadius: '10px',
                                  fontSize: '0.73rem',
                                  fontWeight: 'bold'
                                }}
                              >
                                {cump.pct}% cump.
                              </span>
                            )}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      title="Imprimir solo esta Orden de Corrugado (A4)"
                      onClick={() => imprimirDesdeProgramacion(prog)}
                      style={{ padding: '5px 10px', borderRadius: '6px', border: 'none', backgroundColor: '#0f172a', color: '#fff', fontWeight: 'bold', cursor: 'pointer' }}
                    >
                      🖨️ A4
                    </button>

                    {prog.estado === 'Programada' && (
                      <>
                        <button type="button" onClick={() => moverEnCola(idx, -1)} style={{ padding: '5px 9px', cursor: 'pointer' }} title="Subir puesto">⬆️</button>
                        <button type="button" onClick={() => moverEnCola(idx, 1)} style={{ padding: '5px 9px', cursor: 'pointer' }} title="Bajar puesto">⬇️</button>
                        <button type="button" onClick={() => editarProgramaEnMesa(prog)} style={{ padding: '5px 10px', backgroundColor: '#e0f2fe', color: '#0369a1', border: '1px solid #0284c7', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer' }}>
                          ✏️ Cambiar Combinación
                        </button>
                        <button type="button" onClick={() => eliminarPrograma(prog)} style={{ padding: '5px 9px', backgroundColor: '#fee2e2', color: '#dc2626', border: '1px solid #fca5a5', borderRadius: '6px', cursor: 'pointer' }}>
                          🗑️
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* VISTA: MATRIZ DE EQUIVALENCIAS DE CLAVES Y PAPELES */}
      {modoVista === 'MATRIZ_CLAVES' && (
        <div style={{ backgroundColor: '#fff', padding: '1.5rem', borderRadius: '10px', boxShadow: '0 4px 10px rgba(0,0,0,0.06)', borderTop: '5px solid #d97706', marginBottom: '1.5rem' }}>
          <h3 style={{ marginTop: 0, color: '#92400e' }}>📜 Configuración de Claves de Material (T*) y Papeles Alternativos Aprobados</h3>
          <div style={{ display: 'grid', gridTemplateColumns: '275px 1fr', gap: '1.5rem' }}>
            <div style={{ borderRight: '1px solid #e2e8f0', paddingRight: '1rem', display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '540px', overflowY: 'auto' }}>
              {claves.filter(c => esClaveCorrugadoraConversion(c.clave)).map(c => {
                const ondaItem = deducirOndaPorClave(c.clave, c);
                const esSFItem = ondaItem === 'SF';
                const esDobleItem = ondaItem === 'CB' || ondaItem === 'CE';
                const claveLista =
                  (esSFItem || esCodigoPapelOficial(c.liner_ext_ideal)) &&
                  esCodigoPapelOficial(c.medium_ideal) &&
                  esCodigoPapelOficial(c.liner_int_ideal) &&
                  (!esDobleItem || (esCodigoPapelOficial(c.entretapa_ideal) && esCodigoPapelOficial(c.onda2_ideal))) &&
                  (!c.es_dual_arch || esCodigoPapelOficial(c.onda_refuerzo_ideal));

                return (
                  <button
                    key={c.clave}
                    type="button"
                    onClick={() => {
                      setClaveEditando(c);
                      setAltDraft({ liner_ext: '', onda_1: '', entretapa: '', onda_2: '', onda_refuerzo: '', liner_int: '' });
                    }}
                    style={{
                      padding: '9px 12px', textAlign: 'left', borderRadius: '6px',
                      border: claveEditando?.clave === c.clave ? '2px solid #d97706' : '1px solid #cbd5e1',
                      backgroundColor: claveEditando?.clave === c.clave ? '#fef3c7' : '#f8fafc',
                      fontWeight: 'bold', cursor: 'pointer',
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px'
                    }}
                  >
                    <span>
                      {c.clave}{' '}
                      <span style={{ fontSize: '0.74rem', color: '#64748b' }}>
                        ({ondaItem}{c.es_dual_arch ? '+DA' : ''})
                      </span>
                    </span>
                    <span title={claveLista ? '100% códigos oficiales' : 'Tiene papeles genéricos o incompletos'} style={{ fontSize: '0.78rem' }}>
                      {claveLista ? '✅' : '⚠️'}
                    </span>
                  </button>
                );
              })}
            </div>

            {claveEditando && (() => {
              const ondaEdit = deducirOndaPorClave(claveEditando.clave, claveEditando);
              const esSFEdit = ondaEdit === 'SF';
              const esDobleEdit = ondaEdit === 'CB' || ondaEdit === 'CE';

              const fuentePapeles =
                catalogoPapeles.length > 0 ? catalogoPapeles : papelesStock;

              const opcionesPapelesReales = Array.from(
                new Map(
                  fuentePapeles
                    .filter((p) => p && p.codigo)
                    .map((p) => [
                      p.codigo,
                      { codigo: p.codigo, nombre: p.nombre || p.codigo, gramaje: p.gramaje || '' }
                    ])
                ).values()
              ).sort((a, b) => String(a.codigo).localeCompare(String(b.codigo)));

              const renderSelectPapel = (campo, label, esDualArch = false) => {
                const valorActual = claveEditando[campo] || '';
                const esGenerico =
                  Boolean(valorActual) && !opcionesPapelesReales.some((p) => p.codigo === valorActual);

                return (
                  <div>
                    <label
                      style={{
                        display: 'block',
                        fontSize: '0.8rem',
                        fontWeight: 'bold',
                        marginBottom: '4px',
                        color: esDualArch ? '#7c3aed' : '#1e293b'
                      }}
                    >
                      {label}
                    </label>
                    <select
                      value={valorActual}
                      onChange={(e) => setClaveEditando({ ...claveEditando, [campo]: e.target.value })}
                      style={{
                        width: '100%',
                        padding: '7px',
                        borderRadius: '6px',
                        border: `1px solid ${esDualArch ? '#7c3aed' : esGenerico ? '#f59e0b' : '#cbd5e1'}`,
                        backgroundColor: esGenerico ? '#fffbeb' : '#ffffff',
                        fontSize: '0.82rem',
                        boxSizing: 'border-box'
                      }}
                    >
                      <option value="">-- Elegir papel con código --</option>
                      {esGenerico && (
                        <option value={valorActual} disabled>
                          ⚠️ Genérico actual: {valorActual} (reemplazar)
                        </option>
                      )}
                      {opcionesPapelesReales.map((p) => (
                        <option key={p.codigo} value={p.codigo}>
                          {p.codigo} — {p.nombre}{p.gramaje ? ` (${p.gramaje}g)` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              };

              const estacionesAlt = [
                ...(!esSFEdit ? [{ key: 'liner_ext', label: '1. Liner Ext' }] : []),
                { key: 'onda_1', label: `${esSFEdit ? '1' : '2'}. Onda 1` },
                ...(!esDobleEdit && claveEditando.es_dual_arch
                  ? [{ key: 'onda_refuerzo', label: `${esSFEdit ? '2' : '3'}. ⚡ Dual Arch` }]
                  : []),
                ...(esDobleEdit
                  ? [
                      { key: 'entretapa', label: '3. Entretapa' },
                      { key: 'onda_2', label: '4. Onda 2' },
                      ...(claveEditando.es_dual_arch ? [{ key: 'onda_refuerzo', label: '5. ⚡ Dual Arch' }] : [])
                    ]
                  : []),
                {
                  key: 'liner_int',
                  label: `${esDobleEdit ? (claveEditando.es_dual_arch ? '6' : '5') : esSFEdit ? (claveEditando.es_dual_arch ? '3' : '2') : (claveEditando.es_dual_arch ? '4' : '3')}. Liner Int`
                }
              ];

              const agregarAlternativaOficial = () => {
                const faltantes = estacionesAlt.filter((est) => !altDraft[est.key]);
                if (faltantes.length > 0) {
                  alert(`⚠️ Elegí código oficial en todas las capas de la alternativa:\n• ${faltantes.map(f => f.label).join('\n• ')}`);
                  return;
                }
                const textoFormateado = estacionesAlt
                  .map((est) => {
                    const p = opcionesPapelesReales.find((x) => x.codigo === altDraft[est.key]);
                    return p ? `${p.codigo}${p.gramaje ? ` ${p.gramaje}` : ''}` : altDraft[est.key];
                  })
                  .join(' + ');

                const prev = Array.isArray(claveEditando.alternativas_aprobadas) ? claveEditando.alternativas_aprobadas : [];
                if (!prev.includes(textoFormateado)) {
                  setClaveEditando({ ...claveEditando, alternativas_aprobadas: [...prev, textoFormateado] });
                }
                setAltDraft({ liner_ext: '', onda_1: '', entretapa: '', onda_2: '', onda_refuerzo: '', liner_int: '' });
              };

              const resG = calcularResumenGramajeClave(claveEditando);
              const kgPor1000m2050 = Math.round(2.05 * 1000 * (resG.total / 1000));
              const ectObj =
                (Number(claveEditando.liner_ext_rct) || 0) +
                (Number(claveEditando.onda1_cct) || 0) +
                (Number(claveEditando.liner_int_rct) || 0) +
                (Number(claveEditando.onda2_cct) || 0) +
                (Number(claveEditando.entretapa_rct) || 0);

              return (
                <form onSubmit={guardarMatrizClave}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
                    <h4 style={{ margin: 0 }}>
                      Editando Clave: <span style={{ color: '#d97706' }}>{claveEditando.clave}</span>
                    </h4>
                    <label style={{ fontSize: '0.84rem', fontWeight: 'bold', color: '#7c3aed', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <input
                        type="checkbox"
                        checked={Boolean(claveEditando.es_dual_arch)}
                        onChange={(e) => setClaveEditando({ ...claveEditando, es_dual_arch: e.target.checked })}
                      />
                      ⚡ Habilitar Dual Arch ({esDobleEdit ? 'Refuerzo Onda 2 → 6 papeles' : esSFEdit ? 'Refuerzo Onda 1 → 3 papeles' : 'Refuerzo Onda 1 → 4 papeles'})
                    </label>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: '10px', marginBottom: '12px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 'bold', marginBottom: '4px' }}>Tipo Onda:</label>
                      <select
                        value={ondaEdit}
                        onChange={(e) => {
                          const nuevaOnda = e.target.value;
                          const esDoble = nuevaOnda === 'CB' || nuevaOnda === 'CE';
                          setClaveEditando({
                            ...claveEditando,
                            onda: nuevaOnda,
                            es_doble_onda: esDoble
                          });
                        }}
                        style={{ width: '100%', padding: '7px', borderRadius: '6px', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '0.82rem' }}
                      >
                        <option value="SF">Simple Faz SF ({claveEditando.es_dual_arch ? '3' : '2'} papeles · sin Liner Ext)</option>
                        <option value="B">Onda B ({claveEditando.es_dual_arch ? '4' : '3'} papeles)</option>
                        <option value="C">Onda C ({claveEditando.es_dual_arch ? '4' : '3'} papeles)</option>
                        <option value="E">Micro Onda E ({claveEditando.es_dual_arch ? '4' : '3'} papeles)</option>
                        <option value="CB">Doble Onda CB ({claveEditando.es_dual_arch ? '6' : '5'} papeles)</option>
                        <option value="CE">Doble Onda CE · Micro ({claveEditando.es_dual_arch ? '6' : '5'} papeles)</option>
                      </select>
                    </div>

                    {!esSFEdit && renderSelectPapel('liner_ext_ideal', '1. Liner Exterior Ideal:')}
                    {renderSelectPapel('medium_ideal', `${esSFEdit ? '1' : '2'}. Onda 1 / Medium Ideal:`)}

                    {!esDobleEdit && claveEditando.es_dual_arch &&
                      renderSelectPapel('onda_refuerzo_ideal', `${esSFEdit ? '2' : '3'}. ⚡ Refuerzo Onda 1 (Dual Arch):`, true)}

                    {esDobleEdit && (
                      <>
                        {renderSelectPapel('entretapa_ideal', '3. Entretapa Ideal:')}
                        {renderSelectPapel('onda2_ideal', '4. Onda 2 Ideal:')}
                        {claveEditando.es_dual_arch &&
                          renderSelectPapel('onda_refuerzo_ideal', '5. ⚡ Refuerzo Onda 2 (Dual Arch):', true)}
                      </>
                    )}

                    {renderSelectPapel(
                      'liner_int_ideal',
                      `${esDobleEdit ? (claveEditando.es_dual_arch ? '6' : '5') : esSFEdit ? (claveEditando.es_dual_arch ? '3' : '2') : (claveEditando.es_dual_arch ? '4' : '3')}. Liner Interior Ideal:`
                    )}
                  </div>

                  <div style={{
                    marginBottom: '12px', padding: '10px 14px', borderRadius: '8px',
                    backgroundColor: resG.total > 0 ? '#f0fdf4' : '#fffbeb',
                    border: `1px solid ${resG.total > 0 ? '#86efac' : '#fde68a'}`,
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px'
                  }}>
                    <div style={{ fontSize: '0.84rem', color: '#0f172a' }}>
                      <strong>⚖️ Gramaje Efectivo Calculado:</strong>{' '}
                      {resG.total > 0 ? (
                        <span style={{ color: '#15803d', fontWeight: 'bold', fontSize: '0.98rem' }}>
                          {resG.total} g/m²
                        </span>
                      ) : (
                        <span style={{ color: '#b45309' }}>
                          Elegí códigos oficiales (ej: OE11 RAI, B01 TUC) para calcular el peso real
                        </span>
                      )}
                      {ectObj > 0 && (
                        <span style={{ marginLeft: '10px', backgroundColor: '#fef3c7', color: '#92400e', padding: '2px 8px', borderRadius: '6px', fontWeight: 'bold', fontSize: '0.78rem', border: '1px solid #f59e0b' }}>
                          🛡️ ECT Objetivo: {ectObj} (RCT/CCT)
                        </span>
                      )}
                      {resG.detalle.length > 0 && (
                        <div style={{ fontSize: '0.75rem', color: '#475569', marginTop: '3px' }}>
                          {resG.detalle.map((d, i) => (
                            <span key={i} style={{ marginRight: '10px' }}>
                              {d.nombre}: <strong>{d.val}</strong> ({d.gramaje > 0 ? `${d.gramaje}g × ${d.factor} = ${d.efectivo}g` : 'sin gramaje'})
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    {resG.total > 0 && (
                      <div style={{ fontSize: '0.8rem', fontWeight: 'bold', color: '#0369a1', backgroundColor: '#e0f2fe', padding: '4px 10px', borderRadius: '6px' }}>
                        📏 Ref. 1.000 mts (2050 mm) ≈ {kgPor1000m2050.toLocaleString('es-AR')} kg
                      </div>
                    )}
                  </div>

                  <div style={{ backgroundColor: '#f8fafc', padding: '12px', borderRadius: '8px', border: '1px solid #cbd5e1', marginBottom: '12px' }}>
                    <label style={{ fontSize: '0.84rem', fontWeight: 'bold', display: 'block', marginBottom: '6px', color: '#0f172a' }}>
                      🔄 Papeles / Gramajes Alternativos Aprobados (Solo Códigos Oficiales):
                    </label>
                    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${estacionesAlt.length}, minmax(135px, 1fr)) auto`, gap: '6px', alignItems: 'end', marginBottom: '8px' }}>
                      {estacionesAlt.map((est) => (
                        <div key={est.key}>
                          <span style={{ display: 'block', fontSize: '0.72rem', fontWeight: 'bold', color: '#475569', marginBottom: '2px' }}>
                            {est.label}
                          </span>
                          <select
                            value={altDraft[est.key] || ''}
                            onChange={(e) => setAltDraft({ ...altDraft, [est.key]: e.target.value })}
                            style={{ width: '100%', padding: '6px', borderRadius: '5px', border: '1px solid #cbd5e1', fontSize: '0.78rem', backgroundColor: '#fff' }}
                          >
                            <option value="">-- Código --</option>
                            {opcionesPapelesReales.map((p) => (
                              <option key={p.codigo} value={p.codigo}>
                                {p.codigo} ({p.gramaje}g)
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={agregarAlternativaOficial}
                        style={{ padding: '7px 12px', backgroundColor: '#0284c7', color: '#fff', border: 'none', borderRadius: '5px', fontWeight: 'bold', cursor: 'pointer', whiteSpace: 'nowrap', fontSize: '0.8rem' }}
                      >
                        + Agregar Alternativa
                      </button>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {(Array.isArray(claveEditando.alternativas_aprobadas) ? claveEditando.alternativas_aprobadas : []).map((alt, i) => (
                        <span key={i} style={{ backgroundColor: '#e0f2fe', color: '#0369a1', padding: '4px 10px', borderRadius: '15px', fontSize: '0.8rem', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '6px' }}>
                          {alt}
                          <button type="button" onClick={() => setClaveEditando({ ...claveEditando, alternativas_aprobadas: claveEditando.alternativas_aprobadas.filter((_, idx) => idx !== i) })} style={{ background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer', fontWeight: 'bold' }}>✖</button>
                        </span>
                      ))}
                    </div>
                  </div>

                  <button type="submit" style={{ padding: '10px 20px', backgroundColor: '#16a34a', color: '#fff', border: 'none', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer' }}>
                    💾 Guardar Configuración de Clave {claveEditando.clave}
                  </button>
                </form>
              );
            })()}
          </div>
        </div>
      )}

      {/* GRILLA PRINCIPAL DE TRABAJO (2 COLUMNAS: PEDIDOS POR CLAVE | MOTOR IA & MESA MANUAL) */}
      {(modoVista === 'IA' || modoVista === 'MANUAL') && (
        <div style={{ display: 'grid', gridTemplateColumns: '430px 1fr', gap: '1.4rem', alignItems: 'start' }}>

          {/* COLUMNA IZQUIERDA: PEDIDOS PENDIENTES AGRUPADOS POR CLAVE (SOLO "T") */}
          <div style={{ backgroundColor: '#fff', padding: '1.2rem', borderRadius: '10px', boxShadow: '0 4px 10px rgba(0,0,0,0.06)', borderTop: '5px solid #7c3aed' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <h4 style={{ margin: 0, color: '#4c1d95' }}>1. Claves Corrugadora (T*)</h4>
              <label style={{ fontSize: '0.75rem', color: '#475569', cursor: 'pointer', fontWeight: 'bold' }}>
                <input type="checkbox" checked={ocultarClavesVacias} onChange={(e) => setOcultarClavesVacias(e.target.checked)} /> Solo con pendientes
              </label>
            </div>

            {clavesCompatiblesExtra.length > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#fef3c7', border: '1px solid #f59e0b', padding: '5px 8px', borderRadius: '6px', marginBottom: '8px', fontSize: '0.76rem' }}>
                <strong style={{ color: '#92400e' }}>
                  🔗 Mezclando {1 + clavesCompatiblesExtra.length} claves ({[claveSeleccionada, ...clavesCompatiblesExtra].join(' + ')})
                </strong>
                <button type="button" onClick={() => { setClavesCompatiblesExtra([]); setOrdenesSeleccionadasIA([]); setPropuestasIA([]); setPlanCompleto(null); setTramosPlanAprobados([]); }} style={{ background: 'none', border: 'none', color: '#dc2626', fontWeight: 'bold', cursor: 'pointer', fontSize: '0.75rem' }}>
                  ✖ Solo 1
                </button>
              </div>
            )}

            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '10px' }}>
              {clavesVisibles.map(c => {
                const count = pedidos.filter(p => p.clave_material === c.clave).length;
                const esPrincipal = claveSeleccionada === c.clave;
                const esExtra = clavesCompatiblesExtra.includes(c.clave);
                const activa = esPrincipal || esExtra;
                return (
                  <button
                    key={c.clave}
                    type="button"
                    onClick={() => toggleClaveSeleccionada(c.clave)}
                    style={{
                      padding: '5px 10px', borderRadius: '6px',
                      border: esPrincipal ? '2px solid #7c3aed' : esExtra ? '2px solid #d97706' : '1px solid #cbd5e1',
                      backgroundColor: esPrincipal ? '#ede9fe' : esExtra ? '#fef3c7' : '#f8fafc',
                      color: esPrincipal ? '#5b21b6' : esExtra ? '#92400e' : '#334155',
                      fontWeight: 'bold', fontSize: '0.8rem', cursor: 'pointer'
                    }}
                    title="Clic para sumar o quitar esta clave en la cola de programación"
                  >
                    {activa ? '✓ ' : ''}{c.clave} ({count})
                  </button>
                );
              })}
            </div>

            {infoClaveActual && (
              <div style={{ backgroundColor: '#f5f3ff', padding: '8px 10px', borderRadius: '6px', fontSize: '0.78rem', marginBottom: '8px', border: '1px solid #ddd6fe' }}>
                <strong>Receta Ideal {infoClaveActual.clave} ({ondaClaveActual}):</strong>{' '}
                {[
                  ondaClaveActual !== 'SF' ? infoClaveActual.liner_ext_ideal : '',
                  infoClaveActual.medium_ideal,
                  esDobleOndaActual ? infoClaveActual.entretapa_ideal : '',
                  esDobleOndaActual ? infoClaveActual.onda2_ideal : '',
                  infoClaveActual.es_dual_arch ? `⚡${infoClaveActual.onda_refuerzo_ideal}` : '',
                  infoClaveActual.liner_int_ideal
                ].filter(Boolean).join(' / ') || 'Sin configurar en Matriz Claves'}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', padding: '6px 8px', backgroundColor: ordenesSeleccionadasIA.length > 0 ? '#ede9fe' : '#f8fafc', borderRadius: '6px', border: '1px solid #ddd6fe', fontSize: '0.78rem' }}>
              <strong style={{ color: '#4c1d95' }}>
                {ordenesSeleccionadasIA.length > 0
                  ? `🎯 ${ordenesSeleccionadasIA.length} orden(es) elegidas para hoy`
                  : `Evaluando todas (${pedidosFiltradosClave.length})`}
              </strong>
              {ordenesSeleccionadasIA.length > 0 && (
                <button type="button" onClick={() => setOrdenesSeleccionadasIA([])} style={{ background: 'none', border: 'none', color: '#dc2626', fontWeight: 'bold', cursor: 'pointer', fontSize: '0.76rem' }}>
                  ✖ Limpiar selección
                </button>
              )}
            </div>

            {/* 🔍 LLAMADO RÁPIDO POR # DE PEDIDO Y PRIORIDAD */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const objetivo = pedidosMostradosClave[0] || coincidenciasOtraClave[0];
                if (objetivo) fijarOrdenPrioritaria(objetivo, true);
              }}
              style={{ display: 'flex', gap: '6px', marginBottom: '8px' }}
            >
              <input
                type="text"
                placeholder="🔍 Llamar por # Pedido o Cliente (Enter = ⭐ Prioridad)..."
                value={busquedaPedido}
                onChange={(e) => setBusquedaPedido(e.target.value)}
                style={{
                  flex: 1, padding: '7px 9px', borderRadius: '6px',
                  border: '2px solid #7c3aed', fontSize: '0.8rem', fontWeight: 'bold'
                }}
              />
              {busquedaPedido && (
                <button
                  type="button"
                  onClick={() => setBusquedaPedido('')}
                  style={{ padding: '0 8px', backgroundColor: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold' }}
                >
                  ✖
                </button>
              )}
            </form>

            {forzarOrdenId && (
              <div style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                backgroundColor: '#fef3c7', border: '2px solid #d97706', color: '#92400e',
                padding: '6px 9px', borderRadius: '6px', marginBottom: '8px', fontSize: '0.78rem', fontWeight: 'bold'
              }}>
                <span>⭐ PRIORIDAD ACTIVA: Orden #{forzarOrdenId} (manda en IA y Tramo 1)</span>
                <button
                  type="button"
                  onClick={() => setForzarOrdenId('')}
                  style={{ background: 'none', border: 'none', color: '#dc2626', fontWeight: 'bold', cursor: 'pointer' }}
                >
                  ✖ Quitar
                </button>
              </div>
            )}

            {coincidenciasOtraClave.length > 0 && (
              <div style={{ backgroundColor: '#eff6ff', border: '1px solid #3b82f6', borderRadius: '6px', padding: '7px 9px', marginBottom: '8px', fontSize: '0.77rem' }}>
                <strong style={{ color: '#1d4ed8', display: 'block', marginBottom: '4px' }}>
                  ↗ Encontrado en otra clave:
                </strong>
                {coincidenciasOtraClave.map(c => (
                  <button
                    key={c.numero_orden}
                    type="button"
                    onClick={() => fijarOrdenPrioritaria(c, true)}
                    style={{
                      width: '100%', textAlign: 'left', marginBottom: '4px', padding: '5px 7px',
                      backgroundColor: '#fff', border: '1px solid #93c5fd', borderRadius: '5px',
                      cursor: 'pointer', fontWeight: 'bold', color: '#1e3a8a', fontSize: '0.76rem'
                    }}
                  >
                    ⭐ #{c.numero_orden} · {c.clave_material} ({c.cliente}) → Ir y Combinar
                  </button>
                ))}
              </div>
            )}

            <div style={{ maxHeight: '560px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {cargando ? (
                <p style={{ color: '#64748b', textAlign: 'center' }}>Cargando pedidos...</p>
              ) : pedidosMostradosClave.length === 0 ? (
                <p style={{ color: '#64748b', textAlign: 'center', fontStyle: 'italic' }}>No hay pedidos pendientes para esta clave.</p>
              ) : (
                pedidosMostradosClave.map(ord => {
                  const estaElegida = ordenesSeleccionadasIA.includes(Number(ord.numero_orden));
                  const totalOrig = Number(ord.planchas_originales) || Number(ord.planchas_necesarias) || 0;
                  const pend = Number(ord.cantidad_pendiente) || 0;
                  const esParcial = totalOrig > 0 && pend < totalOrig;
                  const pctFaltante = totalOrig > 0 ? Math.max(1, Math.round((pend / totalOrig) * 100)) : 100;
                  const pctProg = Math.max(0, 100 - pctFaltante);
                  const esPrioritaria = Number(forzarOrdenId) === Number(ord.numero_orden);

                  return (
                    <div
                      key={ord.numero_orden}
                      style={{
                        padding: '10px',
                        borderRadius: '6px',
                        border: esPrioritaria ? '2px solid #d97706' : estaElegida ? '2px solid #7c3aed' : esParcial ? '2px solid #f59e0b' : '1px solid #e2e8f0',
                        backgroundColor: esPrioritaria ? '#fefce8' : estaElegida ? '#f5f3ff' : esParcial ? '#fffbeb' : '#fff',
                        fontSize: '0.82rem'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                          <input type="checkbox" checked={estaElegida} onChange={() => toggleSeleccionOrdenIA(ord.numero_orden)} />
                          <strong style={{ color: esPrioritaria ? '#92400e' : '#1e40af', fontSize: '0.92rem' }}>
                            {esPrioritaria ? '⭐ ' : ''}#{ord.numero_orden} · {ord.clave_material}
                          </strong>
                        </label>
                        <span style={{ backgroundColor: '#fef3c7', color: '#92400e', padding: '2px 7px', borderRadius: '4px', fontWeight: 'bold', fontSize: '0.75rem' }}>
                          {ord.ancho_mm} × {ord.largo_mm} mm
                        </span>
                      </div>

                      {esParcial && (
                        <div style={{ marginTop: '5px', backgroundColor: '#ffedd5', color: '#c2410c', border: '1px solid #fb923c', borderRadius: '5px', padding: '4px 8px', fontSize: '0.76rem', fontWeight: 'bold' }}>
                          🟠 Parcial: {pctProg}% prog. · Falta {pctFaltante}% ({pend} de {totalOrig} pl.)
                        </div>
                      )}

                      <div style={{ fontWeight: 'bold', color: '#1e293b', marginTop: '4px' }}>{ord.cliente}</div>
                      <div style={{ color: '#64748b', fontSize: '0.76rem' }}>{ord.producto_descripcion}</div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px', marginTop: '6px', paddingTop: '6px', borderTop: '1px dashed #e2e8f0' }}>
                        <span>
                          {esParcial ? 'Restan:' : 'Planchas:'} <strong>{pend}</strong>
                          {esParcial ? ` / ${totalOrig}` : ` (${ord.cantidad_pendiente} caj.)`}
                        </span>
                        <div style={{ display: 'flex', gap: '4px' }}>
                          <button
                            type="button"
                            onClick={() => fijarOrdenPrioritaria(ord, true)}
                            style={{
                              padding: '3px 7px',
                              backgroundColor: esPrioritaria ? '#d97706' : '#7c3aed',
                              color: '#fff', border: 'none', borderRadius: '4px',
                              fontSize: '0.72rem', fontWeight: 'bold', cursor: 'pointer'
                            }}
                          >
                            {esPrioritaria ? '⭐ Prioridad' : '⭐ Combinar'}
                          </button>
                          <button type="button" onClick={() => agregarOrdenAMesaManual(ord)} style={{ padding: '3px 7px', backgroundColor: '#0284c7', color: '#fff', border: 'none', borderRadius: '4px', fontSize: '0.72rem', fontWeight: 'bold', cursor: 'pointer' }}>
                            + Mesa
                          </button>
                          <button
                            type="button"
                            title="Dar por cumplido / cerrar saldo pendiente"
                            onClick={() => darPorCumplidoPendiente(ord)}
                            style={{ padding: '3px 7px', backgroundColor: '#16a34a', color: '#fff', border: 'none', borderRadius: '4px', fontSize: '0.72rem', fontWeight: 'bold', cursor: 'pointer' }}
                          >
                            ✓ Cumplido
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* COLUMNA DERECHA: CEREBRO IA / MESA MANUAL + SUSTITUCIÓN DE PAPEL */}
          <div style={{ backgroundColor: '#fff', padding: '1.4rem', borderRadius: '10px', boxShadow: '0 4px 10px rgba(0,0,0,0.06)', borderTop: `5px solid ${modoVista === 'IA' ? '#7c3aed' : '#0284c7'}` }}>

            {/* PANEL DE OVERRIDE DE PAPEL */}
            <div style={{ backgroundColor: usarPapelAlternativo ? '#fffbeb' : '#f8fafc', border: usarPapelAlternativo ? '2px solid #f59e0b' : '1px solid #cbd5e1', borderRadius: '8px', padding: '12px', marginBottom: '1.2rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                <label style={{ fontWeight: 'bold', color: '#0f172a', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.9rem' }}>
                  <input type="checkbox" checked={usarPapelAlternativo} onChange={(e) => setUsarPapelAlternativo(e.target.checked)} />
                  🔄 Usar Papel / Gramaje Alternativo Manual (reservar el papel ideal para otro producto)
                </label>

                <label style={{ fontSize: '0.82rem', fontWeight: 'bold', color: '#065f46', cursor: 'pointer' }}>
                  <input type="checkbox" checked={habilitarConversionAlAprobar} onChange={(e) => setHabilitarConversionAlAprobar(e.target.checked)} /> Habilitar órdenes en Conversión al aprobar
                </label>
              </div>

              {usarPapelAlternativo && (
                <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px dashed #f59e0b' }}>
                  {formulasClaveActual.length > 0 && (
                    <div style={{ marginBottom: '10px', backgroundColor: '#fef3c7', padding: '8px 10px', borderRadius: '6px', border: '1px solid #f59e0b' }}>
                      <label style={{ fontSize: '0.78rem', fontWeight: 'bold', color: '#92400e', display: 'block', marginBottom: '4px' }}>
                        ⚡ Cargar Fórmula Aprobada de RECETAS.csv ({formulasClaveActual.length} opciones para {claveSeleccionada}):
                      </label>
                      <select
                        defaultValue=""
                        onChange={(e) => aplicarFormulaReceta(e.target.value)}
                        style={{ width: '100%', padding: '7px', borderRadius: '5px', border: '1px solid #d97706', fontWeight: 'bold', fontSize: '0.82rem', backgroundColor: '#fff' }}
                      >
                        <option value="">-- Elegir fórmula Original o Alternativa para pre-cargar bobinas --</option>
                        {formulasClaveActual.map((f, idx) => {
                          const txt = [
                            f.liner_ext,
                            f.onda_1,
                            f.entretapa,
                            f.onda_2,
                            f.onda_refuerzo ? `⚡${f.onda_refuerzo}` : '',
                            f.liner_int
                          ].filter(Boolean).join(' / ');
                          const disp = evaluarDisponibilidadFormulaReceta(f, anchoReferencia);
                          const textoDisp = disp.completa
                            ? `Stock OK ${anchoReferencia > 0 ? `${anchoReferencia}mm` : 'activos'}`
                            : disp.sinStockAncho
                              ? `Sin bobinas en ${anchoReferencia}mm`
                              : `Falta: ${disp.faltantesTokens.join(', ')}`;
                          return (
                            <option key={f.id} value={f.id}>
                              {disp.completa ? '✅' : '⚠️'} {f.formula_tipo === 'ORIGINAL' ? '⭐ ORIGINAL' : `🔄 ALT #${idx}`}
                              {f.es_dual_arch ? ' [DUAL ARCH]' : ''}: {txt} ({textoDisp})
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  )}

                  {(() => {
                    const mostrarDoble = esDobleOndaActual || forzarDobleOndaManual;
                    const esSFManual = ondaClaveActual === 'SF' && !mostrarDoble;
                    const estacionesManual = [
                      ...(!esSFManual ? [{ key: 'liner_ext', label: 'Liner Ext' }] : []),
                      { key: 'onda_1', label: 'Onda 1' },
                      ...(!mostrarDoble && usarDualArch ? [{ key: 'onda_refuerzo', label: '⚡ Refuerzo Onda 1 (Dual Arch)' }] : []),
                      ...(mostrarDoble ? [
                        { key: 'entretapa', label: 'Entretapa' },
                        { key: 'onda_2', label: 'Onda 2' },
                        ...(usarDualArch ? [{ key: 'onda_refuerzo', label: '⚡ Refuerzo Onda 2 (Dual Arch)' }] : [])
                      ] : []),
                      { key: 'liner_int', label: 'Liner Int' }
                    ];

                    return (
                      <>
                        <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', marginBottom: '10px', fontSize: '0.8rem', fontWeight: 'bold', color: '#92400e' }}>
                          <label
                            title={esDobleOndaActual ? 'Esta clave ya es Doble Onda por definición' : 'Activar Doble Onda manualmente'}
                            style={{ cursor: esDobleOndaActual ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', gap: '5px', opacity: esDobleOndaActual ? 0.8 : 1 }}
                          >
                            <input
                              type="checkbox"
                              checked={mostrarDoble}
                              disabled={esDobleOndaActual}
                              onChange={(e) => setForzarDobleOndaManual(e.target.checked)}
                            />
                            🧱 Doble Onda ({usarDualArch ? '6' : '5'} papeles)
                          </label>
                          <label style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px', color: '#7c3aed' }}>
                            <input
                              type="checkbox"
                              checked={usarDualArch}
                              onChange={(e) => setUsarDualArch(e.target.checked)}
                            />
                            ⚡ Dual Arch ({mostrarDoble ? 'Refuerzo Onda 2 → 6 papeles' : esSFManual ? 'Refuerzo Onda 1 → 3 papeles' : 'Refuerzo Onda 1 → 4 papeles'})
                          </label>
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
                          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', fontWeight: 'bold', color: '#0369a1', cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={soloAnchoActual}
                              onChange={(e) => setSoloAnchoActual(e.target.checked)}
                            />
                            {anchoReferencia > 0
                              ? `🎯 Mostrar solo bobinas de ${anchoReferencia} mm (desmarcar para ver todos los anchos)`
                              : `🎯 Mostrar solo formatos activos (${anchosActivos.join(', ')} mm)`}
                          </label>

                          <button
                            type="button"
                            onClick={() => { setBusquedaCatalogo(''); setModalTransitoAbierto(true); }}
                            style={{ padding: '4px 10px', backgroundColor: '#0369a1', color: '#fff', border: 'none', borderRadius: '5px', fontWeight: 'bold', cursor: 'pointer', fontSize: '0.76rem' }}
                          >
                            ➕ Cargar papel recién llegado / en tránsito
                          </button>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${estacionesManual.length}, minmax(135px, 1fr))`, gap: '8px', marginBottom: '10px' }}>
                          {estacionesManual.map((est, idx) => (
                            <div key={est.key}>
                              <label style={{ fontSize: '0.75rem', fontWeight: 'bold', display: 'block', marginBottom: '3px', color: est.key === 'onda_refuerzo' ? '#7c3aed' : '#92400e' }}>
                                {idx + 1}. {est.label}:
                              </label>
                              <select
                                value={portabobinasManual[est.key] || ''}
                                onChange={(e) => setPortabobinasManual({ ...portabobinasManual, [est.key]: e.target.value })}
                                style={{ width: '100%', padding: '7px 5px', borderRadius: '5px', border: est.key === 'onda_refuerzo' ? '2px solid #7c3aed' : '1px solid #f59e0b', fontSize: '0.78rem', fontWeight: 'bold', backgroundColor: '#fff' }}
                              >
                                {renderOpcionesPortabobina(est.key)}
                              </select>
                            </div>
                          ))}
                        </div>
                      </>
                    );
                  })()}

                  <div>
                    <label style={{ fontSize: '0.78rem', fontWeight: 'bold', display: 'block', marginBottom: '4px' }}>
                      Motivo / Reserva de Stock (Auditoría):
                    </label>
                    <input
                      type="text"
                      placeholder="Ej: Falta Testliner 145g, usamos Kraft Misionero 125g..."
                      value={motivoAlternativa}
                      onChange={(e) => setMotivoAlternativa(e.target.value)}
                      style={{ width: '100%', padding: '7px', borderRadius: '5px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* MODO 1: SUGERENCIAS DE LA IA */}
            {modoVista === 'IA' && (
              <>
                <div style={{ display: 'flex', gap: '10px', alignItems: 'end', flexWrap: 'wrap', marginBottom: '1.2rem', backgroundColor: '#f5f3ff', padding: '12px', borderRadius: '8px' }}>
                  <div>
                    <label style={{ fontSize: '0.78rem', fontWeight: 'bold', display: 'block', marginBottom: '4px' }}>Trim Máx (%):</label>
                    <input type="number" step="0.5" min="0.5" max="15" value={trimMaxPct} onChange={(e) => setTrimMaxPct(e.target.value)} style={{ width: '85px', padding: '8px', borderRadius: '5px', border: '1px solid #cbd5e1', fontWeight: 'bold' }} />
                  </div>
                  <div>
                 <label style={{ fontSize: '0.78rem', fontWeight: 'bold', display: 'block', marginBottom: '4px' }}>+ Set-up/Scrap (pl.):</label>
                 <input
                   type="number"
                   step="10"
                   min="0"
                   max="500"
                   value={demasiaPlanchas}
                   onChange={(e) => setDemasiaPlanchas(e.target.value)}
                   title="Planchas extra fijas para absorber scrap de corrugadora y set-up de convertidoras (fuera de la tolerancia %)"
                   style={{ width: '95px', padding: '8px', borderRadius: '5px', border: '1px solid #cbd5e1', fontWeight: 'bold' }}
                 />
               </div>
                  <div>
                    <label style={{ fontSize: '0.78rem', fontWeight: 'bold', display: 'block', marginBottom: '4px' }}>Forzar Bobina (Opcional):</label>
                    <select
                      value={forzarAnchoBobina}
                      onChange={(e) => {
                        const val = e.target.value;
                        setForzarAnchoBobina(val);
                        if (val) setBobinaManual(Number(val));
                      }}
                      style={{ padding: '8px', borderRadius: '5px', border: '1px solid #cbd5e1', fontWeight: 'bold' }}
                    >
                      <option value="">-- Todas las activas --</option>
                      {anchosActivos.map(a => <option key={a} value={a}>{a} mm</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: '0.78rem', fontWeight: 'bold', display: 'block', marginBottom: '4px' }}>Incluir Orden # (Opcional):</label>
                    <input type="number" placeholder="Ej: 48341" value={forzarOrdenId} onChange={(e) => setForzarOrdenId(e.target.value)} style={{ width: '110px', padding: '8px', borderRadius: '5px', border: '1px solid #cbd5e1' }} />
                  </div>
                  <button type="button" onClick={() => ejecutarCerebroIA()} disabled={calculandoIA} style={{ padding: '9px 18px', backgroundColor: '#7c3aed', color: '#fff', border: 'none', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer', fontSize: '0.92rem' }}>
                    {calculandoIA ? '⏳ Calculando Trim...' : '⚡ Calcular Combinaciones Óptimas'}
                  </button>
                  <button
                    type="button"
                    onClick={armarPlanCompleto}
                    disabled={calculandoPlan}
                    style={{
                      padding: '10px 16px', backgroundColor: '#5b21b6', color: '#fff',
                      border: 'none', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer'
                    }}
                  >
                    {calculandoPlan ? '⏳ Simulando cascada...' : '🧠 Armar Plan Completo (100%+)'}
                  </button>
                </div>

                {/* PANEL PLAN COMPLETO EN CASCADA */}
                {planCompleto && (
                  <div style={{ backgroundColor: '#faf5ff', border: '2px solid #7c3aed', borderRadius: '10px', padding: '14px', marginBottom: '16px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
                      <h4 style={{ margin: 0, color: '#5b21b6' }}>
                        🧠 Plan Completo en Cascada: {planCompleto.total_tramos} Tramos · {planCompleto.total_metros.toLocaleString('es-AR')} mts · Trim Global: {planCompleto.trim_global_pct}%
                      </h4>
                      <button type="button" onClick={() => { setPlanCompleto(null); setTramosPlanAprobados([]); }} style={{ background: 'none', border: 'none', color: '#dc2626', fontWeight: 'bold', cursor: 'pointer' }}>
                        ✖ Cerrar
                      </button>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>
                      {planCompleto.resumen_pedidos.map(r => {
                        const hor = r.es_adelanto ? etiquetaHorizonte(r.nivel_horizonte) : null;
                        const fechaFmt = formatearFechaCorta(r.fecha_entrega);
                        return (
                          <span key={r.numero_orden} style={{
                            fontSize: '0.76rem', fontWeight: 'bold', padding: '3px 8px', borderRadius: '12px',
                            backgroundColor: hor
                              ? hor.bg
                              : (r.cumplimiento_pct <= r.tope_pct ? '#dcfce7' : '#fef3c7'),
                            color: hor
                              ? hor.color
                              : (r.cumplimiento_pct <= r.tope_pct ? '#15803d' : '#b45309')
                          }}>
                            {hor ? `${hor.texto} ` : ''}
                            #{r.numero_orden}: {r.cumplimiento_pct}%
                            {r.es_adelanto
                              ? (fechaFmt ? ` (Entr. ${fechaFmt})` : ' (Adelanto)')
                              : ` (tope ${r.tope_pct}%)`}
                          </span>
                        );
                      })}
                    </div>

                    {planCompleto.tramos.map(t => {
                      const yaAprobado = tramosPlanAprobados.includes(t.tramo);
                      const horTramo = t.nivel_adelanto > 0 ? etiquetaHorizonte(t.nivel_adelanto) : null;
                      const fechaTramo = formatearFechaCorta(t.fecha_adelanto);
                      return (
                        <div
                          key={t.tramo}
                          style={{
                            backgroundColor: yaAprobado ? '#f0fdf4' : horTramo ? '#f8faff' : '#fff',
                            border: yaAprobado ? '1px solid #86efac' : horTramo ? `2px solid ${horTramo.border}` : '1px solid #ddd6fe',
                            borderRadius: '8px',
                            padding: '8px 12px',
                            marginBottom: '6px',
                            fontSize: '0.84rem'
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                            <div>
                              <strong>Tramo {t.tramo}:</strong> Bobina <strong>{t.ancho_bobina_mm} mm</strong> · Trim <strong>{t.trim_mm} mm ({t.trim_porcentaje}%)</strong> · <strong>{t.metros_lineales.toLocaleString('es-AR')} mts</strong>
                              {horTramo && (
                                <span style={{
                                  marginLeft: '6px', backgroundColor: horTramo.bg, color: horTramo.color,
                                  border: `1px solid ${horTramo.border}`, padding: '2px 7px', borderRadius: '8px',
                                  fontSize: '0.73rem', fontWeight: 'bold'
                                }}>
                                  {horTramo.texto}{fechaTramo ? ` (Entr. ${fechaTramo})` : ''}
                                </span>
                              )}
                              {t.incluye_prioritaria && (
                                <span style={{ marginLeft: '6px', backgroundColor: '#fef3c7', color: '#92400e', border: '1px solid #d97706', padding: '2px 6px', borderRadius: '8px', fontSize: '0.73rem', fontWeight: 'bold' }}>
                                  ⭐ Prioridad{forzarOrdenId ? ` #${forzarOrdenId}` : ''}
                                </span>
                              )}
                              {t.rescata_huerfana && !t.nivel_adelanto && (
                                <span style={{ marginLeft: '6px', backgroundColor: '#ccfbf1', color: '#0f766e', padding: '2px 6px', borderRadius: '8px', fontSize: '0.73rem', fontWeight: 'bold' }}>
                                  🛟 Rescate Huérfana
                                </span>
                              )}
                              {t.fusiona_cierre && (
                                <span style={{ marginLeft: '6px', backgroundColor: '#dbeafe', color: '#1d4ed8', padding: '2px 6px', borderRadius: '8px', fontSize: '0.73rem', fontWeight: 'bold' }}>
                                  🎯 Cierre Fusionado
                                </span>
                              )}
                              {t.cero_seteo_slitter && (
                                <span style={{ marginLeft: '6px', backgroundColor: '#dcfce7', color: '#166534', padding: '2px 6px', borderRadius: '8px', fontSize: '0.73rem', fontWeight: 'bold' }}>
                                  ⚡ Cero Seteo Slitter
                                </span>
                              )}
                              {t.requiere_reproceso_manual && (
                                <span style={{ marginLeft: '6px', backgroundColor: '#fef3c7', color: '#b45309', padding: '2px 6px', borderRadius: '8px', fontSize: '0.73rem', fontWeight: 'bold' }}>
                                  ✂️ {t.total_salidas} pl/corte (Reproceso ×2)
                                </span>
                              )}
                              {t.validado_procusto_veces > 0 && (
                                <span style={{ marginLeft: '6px', backgroundColor: '#ede9fe', color: '#5b21b6', padding: '2px 6px', borderRadius: '8px', fontSize: '0.73rem', fontWeight: 'bold' }}>
                                  🎓 Procusto ×{t.validado_procusto_veces}
                                </span>
                              )}
                              {t.sugerir_esquinero && (
                                <span style={{ marginLeft: '6px', backgroundColor: '#fee2e2', color: '#991b1b', padding: '2px 6px', borderRadius: '8px', fontSize: '0.73rem', fontWeight: 'bold' }}>
                                  🧩 Trim alto: considerar Esquinero
                                </span>     
                              )}
                            </div>

                            <div style={{ display: 'flex', gap: '6px' }}>
                              <button
                                type="button"
                                onClick={() => llevarPropuestaAMesaManual(t)}
                                style={{
                                  padding: '4px 8px',
                                  backgroundColor: '#e0f2fe',
                                  color: '#0369a1',
                                  border: '1px solid #0284c7',
                                  borderRadius: '6px',
                                  fontWeight: 'bold',
                                  fontSize: '0.75rem',
                                  cursor: 'pointer'
                                }}
                              >
                                ✏️ Mesa
                              </button>
                              <button
                                type="button"
                                disabled={yaAprobado}
                                onClick={async () => {
                                  const ok = await aprobarTirada(t, true);
                                  if (ok) {
                                    setTramosPlanAprobados(prev => [...prev, t.tramo]);
                                  }
                                }}
                                style={{
                                  padding: '4px 10px',
                                  backgroundColor: yaAprobado ? '#86efac' : '#16a34a',
                                  color: yaAprobado ? '#14532d' : '#fff',
                                  border: 'none',
                                  borderRadius: '6px',
                                  fontWeight: 'bold',
                                  fontSize: '0.76rem',
                                  cursor: yaAprobado ? 'default' : 'pointer'
                                }}
                              >
                                {yaAprobado ? '✅ Aprobado' : '🚀 Aprobar Tramo'}
                              </button>
                            </div>
                          </div>

                          <div style={{ color: '#334155', marginTop: '4px' }}>
                            {t.pistas.map((p, idx) => {
                              const horP = p.es_adelanto ? etiquetaHorizonte(p.nivel_horizonte) : null;
                              const cerrado = Number(p.cumplimiento_acum_pct) >= 100;
                              return (
                                <span key={idx} style={{ marginRight: '14px', color: horP ? horP.color : '#334155' }}>
                                  • <strong>#{p.numero_orden}</strong> ({p.salidas}×{p.ancho_mm}mm) → {p.planchas_tirada.toLocaleString('es-AR')} pl. (acum. {p.cumplimiento_acum_pct}%)
                                  {p.es_adelanto && (
                                    <strong style={{ marginLeft: '4px', fontSize: '0.76rem' }}>
                                      {cerrado ? `[Cerrado ${p.cumplimiento_acum_pct}%]` : `[Parcial · queda saldo p/su semana]`}
                                    </strong>
                                  )}
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {propuestasIA.length === 0 ? (
                  !planCompleto && (
                    <div style={{ textAlign: 'center', padding: '3rem 1rem', color: '#64748b' }}>
                      <div style={{ fontSize: '3rem', marginBottom: '8px' }}>🤖</div>
                      <h4 style={{ margin: '0 0 6px 0', color: '#334155' }}>Listo para optimizar {[claveSeleccionada, ...clavesCompatiblesExtra].filter(Boolean).join(' + ')}</h4>
                      <p style={{ margin: 0, fontSize: '0.88rem' }}>Presioná <strong>"Calcular Combinaciones Óptimas"</strong> o <strong>"Armar Plan Completo (100%+)"</strong>.</p>
                    </div>
                  )
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {propuestasIA.map((prop, idx) => {
                      const incluyePrior = Boolean(
                        forzarOrdenId && (prop.pistas || []).some(p => Number(p.numero_orden) === Number(forzarOrdenId))
                      );
                      return (
                        <div key={idx} style={{ border: incluyePrior ? '2px solid #d97706' : '2px solid #e2e8f0', borderRadius: '10px', padding: '12px 14px', backgroundColor: idx === 0 ? '#f0fdf4' : '#fff' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              <span style={{ backgroundColor: '#4c1d95', color: '#fff', padding: '3px 9px', borderRadius: '12px', fontSize: '0.78rem', fontWeight: 'bold' }}>Score IA: {prop.score_ia}/100</span>
                              {incluyePrior && (
                                <span style={{ backgroundColor: '#fef3c7', color: '#92400e', border: '1px solid #d97706', padding: '2px 8px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 'bold' }}>
                                  ⭐ Prioridad #{forzarOrdenId}
                                </span>
                              )}
                              {prop.validado_procusto_veces > 0 && (
                                <span style={{ backgroundColor: '#ede9fe', color: '#5b21b6', border: '1px solid #a78bfa', padding: '2px 8px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 'bold' }}>
                                  🎓 Validado Procusto (×{prop.validado_procusto_veces})
                                </span>
                              )}
                              {prop.requiere_retroceso_corte && (
                                <span style={{ backgroundColor: '#fef3c7', color: '#b45309', border: '1px solid #f59e0b', padding: '2px 8px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 'bold' }}>
                                  ✂️ {prop.total_salidas} pl/corte (5 Slitter + Reproceso ×2)
                                </span>
                              )}
                              {prop.incluye_orden_pivote && (
                                <span style={{ backgroundColor: '#e0f2fe', color: '#0369a1', border: '1px solid #38bdf8', padding: '2px 8px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 'bold' }}>
                                  🔗 Orden Pivote (Cascada)
                                </span>
                              )}
                              <strong style={{ fontSize: '1.05rem', color: '#0f172a' }}>Bobina {prop.ancho_bobina_mm} mm</strong>
                              <span style={{ color: colorTrim(prop.trim_porcentaje), fontWeight: 'bold', fontSize: '0.9rem' }}>· Trim: {prop.trim_mm} mm ({prop.trim_porcentaje}%)</span>
                              <span style={{ color: '#0284c7', fontWeight: 'bold', fontSize: '0.9rem' }}>· Corrida: {prop.metros_lineales} mts</span>
                              {prop.consumo_estimado_kg > 0 && <span style={{ color: '#475569', fontWeight: 'bold', fontSize: '0.85rem' }}>· ~{prop.consumo_estimado_kg} kg</span>}
                            </div>

                            <div style={{ display: 'flex', gap: '6px' }}>
                              <button type="button" onClick={() => llevarPropuestaAMesaManual(prop)} style={{ padding: '6px 10px', backgroundColor: '#e0f2fe', color: '#0369a1', border: '1px solid #0284c7', borderRadius: '6px', fontWeight: 'bold', fontSize: '0.8rem', cursor: 'pointer' }}>✏️ Retocar en Mesa</button>
                              <button type="button" onClick={() => aprobarTirada(prop)} style={{ padding: '6px 14px', backgroundColor: '#16a34a', color: '#fff', border: 'none', borderRadius: '6px', fontWeight: 'bold', fontSize: '0.82rem', cursor: 'pointer' }}>🚀 Aprobar Tirada</button>
                            </div>
                          </div>

                          <div style={{ width: '100%', height: '22px', backgroundColor: '#fee2e2', borderRadius: '6px', overflow: 'hidden', display: 'flex', marginBottom: '8px', border: '1px solid #cbd5e1' }}>
                            {prop.pistas.map((p, iP) => (
                              <div key={iP} style={{ width: `${(p.ancho_ocupado_mm / prop.ancho_bobina_mm) * 100}%`, backgroundColor: iP === 0 ? '#2563eb' : '#0d9488', color: '#fff', fontSize: '0.74rem', fontWeight: 'bold', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRight: '2px solid #fff' }}>
                                #{p.numero_orden} ({p.salidas}×{p.ancho_mm}mm)
                              </div>
                            ))}
                            <div style={{ flex: 1, fontSize: '0.7rem', color: '#991b1b', fontWeight: 'bold', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{prop.trim_mm}mm</div>
                          </div>

                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '8px', fontSize: '0.8rem' }}>
                            {prop.pistas.map((p, iP) => (
                              <div key={iP} style={{ backgroundColor: '#f8fafc', padding: '6px 10px', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                                <strong>OP #{p.numero_orden}</strong> ({p.cliente}) — {p.salidas} salida(s) · <strong>{p.planchas_tirada}</strong> planchas ({p.cumplimiento_pct}% del pedido)
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            {/* MODO 2: MESA MANUAL / OVERRIDE DEL PROGRAMADOR */}
            {modoVista === 'MANUAL' && (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <h4 style={{ margin: 0, color: '#0369a1' }}>
                    {editandoProgramaId ? `✏️ Editando Combinación de Tirada #${editandoProgramaId}` : '🛠️ Mesa Manual de Combinación de Bobina y Pistas'}
                  </h4>
                  {editandoProgramaId && (
                    <button type="button" onClick={() => setEditandoProgramaId(null)} style={{ background: 'none', border: 'none', color: '#dc2626', fontWeight: 'bold', cursor: 'pointer' }}>
                      ✖ Cancelar edición
                    </button>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '14px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '1rem', backgroundColor: '#f0f9ff', padding: '12px', borderRadius: '8px' }}>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 'bold', display: 'block' }}>Bobina Madre (mm):</label>
                    <select value={bobinaManual} onChange={e => setBobinaManual(Number(e.target.value))} style={{ padding: '8px', borderRadius: '5px', border: '2px solid #0284c7', fontWeight: 'bold', fontSize: '1rem' }}>
                      {anchos.map(a => <option key={a.id} value={a.ancho_mm}>{a.ancho_mm} mm</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 'bold', display: 'block' }}>Metros Lineales a Correr:</label>
                    <input type="number" min="10" value={metrosManuales} onChange={e => setMetrosManuales(Number(e.target.value))} style={{ width: '120px', padding: '8px', borderRadius: '5px', border: '1px solid #0284c7', fontWeight: 'bold', fontSize: '1rem' }} />
                  </div>
                  <div style={{ marginLeft: 'auto', textAlign: 'right' }}>
                    <span style={{ fontSize: '0.82rem', color: '#475569', display: 'block' }}>Ancho Ocupado: <strong>{anchoOcupadoManual} / {bobinaManual} mm</strong></span>
                    <span style={{ fontSize: '0.78rem', color: salidasSlitterManual > 5 ? '#dc2626' : '#0369a1', fontWeight: 'bold', display: 'block' }}>
                      🔪 Slitter físico: {salidasSlitterManual} / 5 salidas · {planchasPorCorteManual} planchas/corte
                    </span>
                    <span style={{ fontSize: '1.15rem', fontWeight: 'bold', color: colorTrim(trimManualPct) }}>
                      {trimManualMm < 0 ? `❌ EXCEDE ANCHO POR ${Math.abs(trimManualMm)} mm` : `Trim Resultante: ${trimManualMm} mm (${trimManualPct}%)`}
                    </span>
                  </div>
                </div>

                {/* MONITOR DE CONSUMO REAL (CON FACTOR DE ONDA) Y TOPE DE STOCK */}
                {analisisStockManual.detallePuestos.length > 0 && (
                  <div style={{
                    marginBottom: '1rem',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    border: analisisStockManual.faltantes.length > 0 ? '2px solid #dc2626' : '1px solid #cbd5e1',
                    backgroundColor: analisisStockManual.faltantes.length > 0 ? '#fef2f2' : '#f8fafc',
                    fontSize: '0.82rem'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                      <span>
                        ⚖️ <strong>Consumo real (Onda {analisisStockManual.ondaTipo}):</strong>{' '}
                        <strong>{analisisStockManual.consumoTotalKg.toLocaleString('es-AR')} kg</strong>
                        {analisisStockManual.maxMetros !== null && (
                          <> · Tope por stock: <strong>{analisisStockManual.maxMetros.toLocaleString('es-AR')} mts</strong> ({analisisStockManual.papelLimitante?.codigo})</>
                        )}
                      </span>
                      {analisisStockManual.faltantes.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setMetrosManuales(Math.max(10, analisisStockManual.maxMetros || 10))}
                          style={{ padding: '4px 10px', backgroundColor: '#dc2626', color: '#fff', border: 'none', borderRadius: '5px', fontWeight: 'bold', cursor: 'pointer', fontSize: '0.76rem' }}
                        >
                          📉 Ajustar a máximo ({analisisStockManual.maxMetros} mts)
                        </button>
                      )}
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '6px' }}>
                      {analisisStockManual.detallePuestos.map((d, i) => (
                        <span key={i} style={{ backgroundColor: '#e2e8f0', padding: '2px 7px', borderRadius: '4px', fontSize: '0.75rem' }}>
                          {d.puesto.toUpperCase()}: <strong>{d.codigo}</strong> ({d.gramaje}g{d.factor > 1 ? ` ×${d.factor}` : ''}) = <strong>{d.kg} kg</strong>
                        </span>
                      ))}
                    </div>

                    {analisisStockManual.faltantes.length > 0 && (
                      <div style={{ marginTop: '8px', color: '#b91c1c', fontWeight: 'bold' }}>
                        {analisisStockManual.faltantes.map((f, i) => (
                          <div key={i}>
                            ❌ Stock insuficiente de {f.codigo}: requiere {f.requerido.toLocaleString('es-AR')} kg, disponible {f.disponible.toLocaleString('es-AR')} kg (faltan {f.faltanKg.toLocaleString('es-AR')} kg).
                          </div>
                        ))}
                        <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px dashed #fca5a5', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', color: '#7f1d1d' }}>
                            <input
                              type="checkbox"
                              checked={autorizarSinStock}
                              onChange={(e) => setAutorizarSinStock(e.target.checked)}
                            />
                            Autorizar programación sin stock (papel en tránsito / pendiente de carga)
                          </label>
                          <button
                            type="button"
                            onClick={() => { setBusquedaCatalogo(''); setModalTransitoAbierto(true); }}
                            style={{ padding: '4px 10px', backgroundColor: '#0369a1', color: '#fff', border: 'none', borderRadius: '5px', fontWeight: 'bold', cursor: 'pointer', fontSize: '0.75rem' }}
                          >
                            ➕ Cargar papel en tránsito (0 kg)
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {pistasManuales.length === 0 ? (
                  <p style={{ color: '#64748b', textAlign: 'center', padding: '2rem', border: '2px dashed #cbd5e1', borderRadius: '8px' }}>
                    Hacé clic en <strong>"+ Mesa"</strong> en cualquier pedido de la columna izquierda para armar tu combinación manual.
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '1rem' }}>
                    {pistasManuales.map((pm, idx) => {
                      const mult = pm.reproceso_x2 ? 2 : 1;
                      const planchasEquiv = pm.salidas * mult;
                      const anchoFila = (Number(pm.orden.ancho_mm) || 0) * planchasEquiv;
                      const planchasTirada = Math.floor((metrosManuales * 1000) / (pm.orden.largo_mm || 1000)) * planchasEquiv;
                      return (
                        <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', padding: '10px', border: pm.reproceso_x2 ? '2px solid #d97706' : '1px solid #cbd5e1', borderRadius: '6px', backgroundColor: pm.reproceso_x2 ? '#fffbeb' : '#f8fafc' }}>
                          <div>
                            <strong>#{pm.orden.numero_orden}</strong> · {pm.orden.cliente} ({pm.orden.ancho_mm}×{pm.orden.largo_mm} mm · Clave {pm.orden.clave_material})
                            <div style={{ fontSize: '0.78rem', color: '#0369a1', fontWeight: 'bold' }}>
                              Produce <strong>{planchasTirada.toLocaleString('es-AR')} planchas</strong> en {metrosManuales} mts
                              {pm.reproceso_x2 && (
                                <span style={{ marginLeft: '6px', color: '#b45309' }}>
                                  (✂️ Corte Manual Reproceso ×2: {pm.salidas} tira{pm.salidas > 1 ? 's' : ''} doble{pm.salidas > 1 ? 's' : ''} de {pm.orden.ancho_mm * 2} mm)
                                </span>
                              )}
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              onClick={() => toggleReprocesoManual(idx)}
                              title="Marcar tira doble ancho para Corte Manual (se cuenta ×2 en planchas)"
                              style={{
                                padding: '4px 8px',
                                borderRadius: '5px',
                                border: pm.reproceso_x2 ? '2px solid #d97706' : '1px solid #94a3b8',
                                backgroundColor: pm.reproceso_x2 ? '#fef3c7' : '#fff',
                                color: pm.reproceso_x2 ? '#92400e' : '#475569',
                                fontWeight: 'bold',
                                fontSize: '0.75rem',
                                cursor: 'pointer'
                              }}
                            >
                              {pm.reproceso_x2 ? '✂️ Reproceso ×2 ACTIVO' : '✂️ Reproceso (×2)'}
                            </button>
                            <button type="button" onClick={() => cambiarSalidasManual(idx, -1)} style={{ padding: '4px 9px', fontWeight: 'bold' }}>-</button>
                            <strong>
                              {pm.salidas} sal.{pm.reproceso_x2 ? ` (×2 = ${planchasEquiv} pl.)` : ''} = {anchoFila} mm
                            </strong>
                            <button type="button" onClick={() => cambiarSalidasManual(idx, 1)} style={{ padding: '4px 9px', fontWeight: 'bold' }}>+</button>
                            <button type="button" onClick={() => quitarPistaManual(idx)} style={{ background: 'none', border: 'none', color: '#dc2626', fontWeight: 'bold', cursor: 'pointer', marginLeft: '6px' }}>✖</button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {pistasManuales.length > 0 && trimManualMm >= 0 && (
                  <button
                    type="button"
                    disabled={analisisStockManual.faltantes.length > 0 && !autorizarSinStock}
                    onClick={() => {
                      if (salidasSlitterManual > 5) {
                        const okSlitter = window.confirm(
                          `⚠️ ATENCIÓN SLITTER: Esta combinación suma ${salidasSlitterManual} salidas físicas (máximo máquina: 5).\n\n` +
                          `Para 6 o 7 planchas/corte, activá "✂️ Reproceso (×2)" en 1 o 2 tiras dobles.\n\n¿Querés enviarla igual así?`
                        );
                        if (!okSlitter) return;
                      }

                      if (analisisStockManual.faltantes.length > 0) {
                        const resumenFalt = analisisStockManual.faltantes
                          .map(f => `• ${f.codigo}: faltan ${f.faltanKg.toLocaleString('es-AR')} kg`)
                          .join('\n');
                        const confirma = window.confirm(
                          `⚠️ OJO: NO TENÉS STOCK CARGADO PARA ESTA CORRIDA:\n\n${resumenFalt}\n\n¿Querés programarlo igual?\n(Quedará con saldo negativo temporal hasta que Depósito cargue el ingreso).`
                        );
                        if (!confirma) return;
                      }

                      const pistasConsolidadas = consolidarPistasManualesParaEnvio();

                      aprobarTirada({
                        clave_material: pistasManuales[0].orden.clave_material,
                        ancho_bobina_mm: bobinaManual,
                        ancho_utilizado_mm: anchoOcupadoManual,
                        trim_mm: trimManualMm,
                        trim_porcentaje: trimManualPct,
                        metros_lineales: metrosManuales,
                        consumo_estimado_kg: analisisStockManual.consumoTotalKg,
                        es_alternativa_manual: usarPapelAlternativo || analisisStockManual.faltantes.length > 0,
                        motivo_alternativa: analisisStockManual.faltantes.length > 0
                          ? `⚠️ PROGRAMADA SIN STOCK (EN TRÁNSITO) — ${motivoAlternativa || 'Verificar ingreso de papel'}`
                          : motivoAlternativa,
                        pistas: pistasConsolidadas
                      });
                      setAutorizarSinStock(false);
                    }}
                    style={{
                      width: '100%',
                      padding: '12px',
                      backgroundColor: analisisStockManual.faltantes.length > 0
                        ? (autorizarSinStock ? '#d97706' : '#94a3b8')
                        : '#16a34a',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '8px',
                      fontWeight: 'bold',
                      fontSize: '1rem',
                      cursor: (analisisStockManual.faltantes.length > 0 && !autorizarSinStock) ? 'not-allowed' : 'pointer'
                    }}
                  >
                    {analisisStockManual.faltantes.length > 0
                      ? (autorizarSinStock
                          ? '⚠️ Programar Igual (Con Papel en Tránsito / Stock Negativo)'
                          : '🚫 Stock insuficiente — Tildá la autorización o ajustá los metros')
                      : editandoProgramaId
                        ? '💾 Guardar Cambio de Combinación'
                        : '🚀 Aprobar Tirada Manual y Enviar a Corrugadora'}
                  </button>
                )}
              </div>
            )}

          </div>

        </div>
      )}

      {/* MODAL BUSCADOR DE CATÁLOGO OFICIAL (PAPEL EN TRÁNSITO / RECIÉN LLEGADO) */}
      {modalTransitoAbierto && (
        <div style={{
          position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.55)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '1rem'
        }}>
          <div style={{
            backgroundColor: '#fff', borderRadius: '10px', width: '100%', maxWidth: '640px',
            maxHeight: '80vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 40px rgba(0,0,0,0.25)'
          }}>
            <div style={{ padding: '14px 16px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h4 style={{ margin: 0, color: '#0369a1' }}>🚚 Habilitar Papel Oficial en Tránsito ({anchoModalTransito} mm)</h4>
                <small style={{ color: '#64748b' }}>Elegí el código exacto del Catálogo Oficial para no duplicar nombres al cruzar con MACRO_BOBINAS.</small>
              </div>
              <button type="button" onClick={() => setModalTransitoAbierto(false)} style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#64748b' }}>✖</button>
            </div>

            <div style={{ padding: '12px 16px', borderBottom: '1px solid #f1f5f9' }}>
              <input
                type="text"
                autoFocus
                placeholder="Buscar por código, nombre, tipo o gramaje (ej: OE11, Rainap, 180)..."
                value={busquedaCatalogo}
                onChange={(e) => setBusquedaCatalogo(e.target.value)}
                style={{ width: '100%', padding: '9px 12px', borderRadius: '6px', border: '2px solid #0284c7', fontSize: '0.9rem', boxSizing: 'border-box' }}
              />
            </div>

            <div style={{ overflowY: 'auto', padding: '10px 16px', flex: 1 }}>
              {catalogoPapeles.length === 0 ? (
                <p style={{ textAlign: 'center', color: '#b45309', backgroundColor: '#fef3c7', padding: '14px', borderRadius: '8px', fontSize: '0.85rem' }}>
                  ⚠️ El Catálogo Oficial está vacío. Sincronizá <strong>REGISTRO DE PAPELES.csv</strong> una sola vez desde <strong>📦 Sincronizar Lote</strong>.
                </p>
              ) : (
                catalogoPapeles
                  .filter((c) => {
                    const q = busquedaCatalogo.trim().toLowerCase();
                    if (!q) return true;
                    return `${c.codigo} ${c.nombre} ${c.tipo_papel} ${c.gramaje}`.toLowerCase().includes(q);
                  })
                  .slice(0, 60)
                  .map((item) => (
                    <div
                      key={item.codigo}
                      style={{
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px',
                        padding: '8px 10px', borderBottom: '1px solid #f1f5f9', fontSize: '0.84rem'
                      }}
                    >
                      <div>
                        <strong style={{ color: '#0f172a' }}>{item.codigo}</strong>{' '}
                        <span style={{ backgroundColor: '#e0f2fe', color: '#0369a1', padding: '1px 6px', borderRadius: '4px', fontSize: '0.74rem', fontWeight: 'bold' }}>
                          {item.gramaje}g
                        </span>{' '}
                        <span style={{ color: '#475569' }}>{item.nombre}</span>
                        <div style={{ fontSize: '0.73rem', color: '#64748b' }}>
                          {item.tipo_papel}{item.fabricante ? ` · ${item.fabricante}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => habilitarPapelDesdeCatalogo(item)}
                        style={{ padding: '6px 12px', backgroundColor: '#0284c7', color: '#fff', border: 'none', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer', whiteSpace: 'nowrap', fontSize: '0.78rem' }}
                      >
                        + Habilitar ({anchoModalTransito} mm)
                      </button>
                    </div>
                  ))                            
              )}
            </div>
          </div>
        </div>
      )}

      <ModalSincronizadorLote
        abierto={modalSyncAbierto}
        onCerrar={() => setModalSyncAbierto(false)}
        onSincronizacionCompleta={cargarContexto}
      />

      <ModalEntrenamientoIA
        abierto={modalEntrenamientoAbierto}
        onCerrar={() => setModalEntrenamientoAbierto(false)}
      />

    </div>
  );
}