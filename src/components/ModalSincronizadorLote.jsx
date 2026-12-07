import { useState } from 'react';
import { apiFetch } from '../services/api';

const parseNumAR = (v) => {
  if (!v) return 0;
  const n = parseFloat(String(v).replace(/"/g, '').replace(/\./g, '').replace(',', '.').trim());
  return isNaN(n) ? 0 : n;
};

const leerArchivo = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(String(e.target.result || '').replace(/^\uFEFF/, ''));
    reader.onerror = reject;
    reader.readAsText(file, 'UTF-8');
  });

const detectarTipoCSV = (nombre, texto) => {
  const lineas = texto.split(/\r\n|\n/).filter(l => l.trim());
  const h = (lineas[0] || '').toLowerCase();
  const n = nombre.toLowerCase();

  if (n.includes('reporte_nomenclatura')) return { tipo: 'IGNORAR', prioridad: 99, label: 'Duplicado de REGISTROS (ignorado)' };
  if (h.includes('factor de onda')) return { tipo: 'IGNORAR', prioridad: 99, label: 'TIPOS DE ONDA (fijo en BD)' };

  if (h.includes('clave') && h.includes('liner.ext')) return { tipo: 'CLAVES', prioridad: 1, label: 'CLAVES (Recetas Base)' };
  if (h.includes('tipo de papel') && h.includes('fabricante') && h.includes('gramaje')) return { tipo: 'CATALOGO', prioridad: 2, label: 'REGISTROS (Catálogo Oficial)' };
  if (h.includes('claves') && h.includes('formula')) return { tipo: 'RECETAS', prioridad: 3, label: 'RECETAS (Original/Alt.)' };
  if (h.includes('código de barras') && h.includes('diámetro')) return { tipo: 'BOBINAS', prioridad: 4, label: 'MACRO_BOBINAS (Stock Real)' };
  if (h.includes('trazados') && h.includes('corrugado')) return { tipo: 'TRAZADORES', prioridad: 5, label: 'TRAZADORES' };
  if (h.includes('planchas necesarias') || (h.includes('bocas') && h.includes('cumpl.'))) return { tipo: 'PEDIDOS', prioridad: 6, label: 'PEDIDOS / PENDIENTES' };

  return { tipo: 'DESCONOCIDO', prioridad: 99, label: 'Formato no reconocido' };
};

export default function ModalSincronizadorLote({ abierto, onCerrar, onSincronizacionCompleta }) {
  const [ejecutando, setEjecutando] = useState(false);
  const [logs, setLogs] = useState([]);

  if (!abierto) return null;

  const procesarLote = async (e) => {
    const archivos = Array.from(e.target.files || []);
    if (archivos.length === 0) return;

    setEjecutando(true);
    setLogs([]);

    const preparados = [];
    for (const file of archivos) {
      const texto = await leerArchivo(file);
      const info = detectarTipoCSV(file.name, texto);
      preparados.push({ file, texto, ...info });
    }

    // Orden automático: CLAVES -> CATALOGO -> RECETAS -> BOBINAS -> TRAZADORES -> PEDIDOS
    preparados.sort((a, b) => a.prioridad - b.prioridad);

    const resultados = [];
    for (const item of preparados) {
      if (item.tipo === 'IGNORAR' || item.tipo === 'DESCONOCIDO') {
        resultados.push({ archivo: item.file.name, ok: null, msg: item.label });
        setLogs([...resultados]);
        continue;
      }

      try {
        const lineas = item.texto.split(/\r\n|\n/).filter(l => l.trim());
        const header = lineas[0].toLowerCase();
        let res;

        if (item.tipo === 'CLAVES') {
          const tieneRct = header.includes('rct');
          const claves = lineas.slice(1).map(l => {
            const c = l.split(';');
            if (tieneRct) {
              return {
                clave: c[0]?.trim(),
                liner_ext_ideal: c[1]?.trim(), liner_ext_gramaje: parseNumAR(c[2]),
                medium_ideal: c[4]?.trim(), onda1_gramaje: parseNumAR(c[5]),
                liner_int_ideal: c[7]?.trim(), liner_int_gramaje: parseNumAR(c[8]),
                onda2_ideal: c[10]?.trim(), onda2_gramaje: parseNumAR(c[11]),
                entretapa_ideal: c[13]?.trim(), entretapa_gramaje: parseNumAR(c[14])
              };
            }
            // Formato nuevo CLAVES_2.csv (11 columnas)
            return {
              clave: c[0]?.trim(),
              liner_ext_ideal: c[1]?.trim(), liner_ext_gramaje: parseNumAR(c[2]),
              medium_ideal: c[3]?.trim(), onda1_gramaje: parseNumAR(c[4]),
              liner_int_ideal: c[5]?.trim(), liner_int_gramaje: parseNumAR(c[6]),
              onda2_ideal: c[7]?.trim(), onda2_gramaje: parseNumAR(c[8]),
              entretapa_ideal: c[9]?.trim(), entretapa_gramaje: parseNumAR(c[10])
            };
          }).filter(x => x.clave);

          res = await apiFetch('/api/corrugadora-sync/sync-claves', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ claves })
          });
        } else if (item.tipo === 'CATALOGO') {
          const papeles = lineas.slice(1).map(l => {
            const c = l.split(';');
            return {
              codigo: c[0]?.trim(), nombre: c[1]?.trim(), precio_kg: parseNumAR(c[2]),
              fabricante: c[3]?.trim(), proveedor: c[4]?.trim(),
              gramaje: parseNumAR(c[6]), tipo_papel: c[7]?.trim()
            };
          }).filter(x => x.codigo);

          res = await apiFetch('/api/corrugadora-sync/sync-catalogo', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ papeles })
          });
        } else if (item.tipo === 'RECETAS') {
          const recetas = lineas.slice(1).map(l => {
            const c = l.split(';').map(x => (x || '').trim());
            const clave = c[0];
            if (!clave) return null;
            const esDoble = Boolean(c[4] && c[5]);
            return {
              clave,
              formula_tipo: c[6] || 'ORIGINAL',
              es_doble_onda: esDoble,
              liner_ext: c[1] || null,
              onda_1: c[2] || null,
              entretapa: esDoble ? c[3] : null,
              onda_2: esDoble ? c[4] : null,
              liner_int: esDoble ? c[5] : c[3]
            };
          }).filter(Boolean);

          res = await apiFetch('/api/corrugadora-sync/sync-recetas', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ recetas })
          });
        } else if (item.tipo === 'BOBINAS') {
          const bobinas = lineas.slice(1).map(l => {
            const c = l.split(';');
            return {
              tipo_papel: c[2]?.trim(),
              papel: c[3]?.trim(),
              proveedor: c[4]?.trim(),
              fabricante: c[5]?.trim(),
              ancho_mm: parseNumAR(c[6]),
              gramaje: parseNumAR(c[9]),
              peso_kg: parseNumAR(c[11]),
              color: c[16]?.trim()
            };
          }).filter(x => x.papel && x.ancho_mm > 0 && x.peso_kg > 0);

          res = await apiFetch('/api/corrugadora-sync/sync-bobinas', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ bobinas })
          });
        } else if (item.tipo === 'TRAZADORES') {
          const mapaTraz = new Map();
          for (const l of lineas.slice(1)) {
            const c = l.split(';');
            const cod = (c[2] || '').trim();
            const traz = (c[5] || '').trim();
            if (cod && traz && traz !== '0') mapaTraz.set(cod, traz);
          }
          const trazadores = Array.from(mapaTraz.entries()).map(([codigo_producto, trazados]) => ({ codigo_producto, trazados }));

          res = await apiFetch('/api/corrugadora-sync/sync-trazadores', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ trazadores })
          });
        } else if (item.tipo === 'PEDIDOS') {
          const esMaestro = header.includes('bocas') && header.includes('cumpl.');
          const pendientes = lineas.slice(1).map(l => {
            const c = l.split(';');
            if (esMaestro) {
              const cumpl = String(c[31] || '').toUpperCase().includes('VERDAD');
              const anulado = String(c[32] || '').toUpperCase().includes('VERDAD');
              if (cumpl || anulado) return null;
              const cant = parseNumAR(c[20]);
              const bocas = Math.max(1, parseNumAR(c[27]) || 1);
              const planchas = Math.ceil(cant / bocas);
              return {
                numero_orden: parseInt(String(c[0] || '').replace(/\./g, ''), 10),
                fecha_pedido: c[1]?.trim(), fecha_entrega: c[2]?.trim(),
                clave_material: String(c[9] || '').replace(/\s+/g, ' ').trim(),
                ancho_pref_mm: parseNumAR(c[11]) || null, codigo_producto: c[10]?.trim(),
                cliente: c[5]?.trim(), descripcion: c[13]?.trim(),
                largo_mm: parseNumAR(c[17]), ancho_mm: parseNumAR(c[18]),
                cant_pedido: cant, cajas: cant, planchas_necesarias: planchas, pendiente: planchas,
                m2_pendientes: parseNumAR(c[22]), primer_pedido: String(c[16] || '').toUpperCase().includes('VERDAD'), progr_siguiente: 0
              };
            }
            return {
              numero_orden: parseInt(String(c[0] || '').replace(/\./g, ''), 10),
              fecha_pedido: c[1]?.trim(), fecha_entrega: c[2]?.trim(), clave_material: c[3]?.trim(),
              ancho_pref_mm: parseNumAR(c[4]) || null, codigo_producto: c[5]?.trim(),
              cliente: c[6]?.trim(), descripcion: c[7]?.trim(),
              largo_mm: parseNumAR(c[8]), ancho_mm: parseNumAR(c[9]),
              cant_pedido: parseNumAR(c[10]), cajas: parseNumAR(c[11]),
              planchas_necesarias: parseNumAR(c[12]), pendiente: parseNumAR(c[13]),
              m2_pendientes: parseNumAR(c[14]), primer_pedido: String(c[15] || '').toUpperCase().includes('VERDAD'), progr_siguiente: parseNumAR(c[16])
            };
          }).filter(x => x && x.numero_orden && x.pendiente > 0);

          res = await apiFetch('/api/corrugadora/importar-pendientes', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ pendientes, reemplazar_cola: true })
          });
        }

        const data = await res.json();
        resultados.push({ archivo: item.file.name, ok: res.ok, msg: res.ok ? data.mensaje : data.error });
      } catch (err) {
        resultados.push({ archivo: item.file.name, ok: false, msg: err.message });
      }
      setLogs([...resultados]);
    }

    setEjecutando(false);
    e.target.value = '';
    if (onSincronizacionCompleta) onSincronizacionCompleta();
  };

  return (
    <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '1rem' }}>
      <div style={{ backgroundColor: '#fff', borderRadius: '12px', width: '100%', maxWidth: '620px', padding: '1.4rem', boxShadow: '0 20px 40px rgba(0,0,0,0.25)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <h3 style={{ margin: 0, color: '#0f766e' }}>📦 Sincronizador en Lote — Nube (1 Clic)</h3>
          <button type="button" onClick={onCerrar} style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#64748b' }}>✖</button>
        </div>

        <p style={{ fontSize: '0.84rem', color: '#475569', marginTop: 0 }}>
          Seleccioná todos tus CSV juntos (<strong>Ctrl + A</strong>). El sistema los ordena automáticamente:
          <strong> CLAVES → REGISTROS → RECETAS → MACRO_BOBINAS → TRAZADORES → PEDIDOS</strong>.
        </p>

        <label style={{
          display: 'block', textAlign: 'center', padding: '14px', borderRadius: '8px',
          backgroundColor: ejecutando ? '#94a3b8' : '#0f766e', color: '#fff',
          fontWeight: 'bold', cursor: ejecutando ? 'wait' : 'pointer', marginBottom: '12px'
        }}>
          {ejecutando ? '⏳ Sincronizando archivos en orden...' : '📂 Seleccionar CSVs (1 o todos juntos)'}
          <input type="file" accept=".csv" multiple disabled={ejecutando} onChange={procesarLote} style={{ display: 'none' }} />
        </label>

        {logs.length > 0 && (
          <div style={{ maxHeight: '260px', overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '10px', backgroundColor: '#f8fafc', fontSize: '0.82rem' }}>
            {logs.map((l, i) => (
              <div key={i} style={{ marginBottom: '6px', color: l.ok === true ? '#15803d' : l.ok === false ? '#dc2626' : '#64748b' }}>
                <strong>{l.ok === true ? '✅' : l.ok === false ? '❌' : '⏭️'} {l.archivo}:</strong> {l.msg}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}