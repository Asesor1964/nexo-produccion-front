import { useState, useEffect } from 'react';
import { apiFetch } from '../services/api';

// Lector de línea CSV con separador ";" que respeta comillas (ej: "108; 285" y "TBC6LE ""RH"" BLANCO")
const parsearLineaCSV = (linea) => {
  const resultado = [];
  let actual = '';
  let enComillas = false;
  for (let i = 0; i < linea.length; i++) {
    const ch = linea[i];
    if (ch === '"') {
      if (enComillas && linea[i + 1] === '"') {
        actual += '"';
        i++;
      } else {
        enComillas = !enComillas;
      }
    } else if (ch === ';' && !enComillas) {
      resultado.push(actual.trim());
      actual = '';
    } else {
      actual += ch;
    }
  }
  resultado.push(actual.trim());
  return resultado;
};

const parseNumAR = (v) => {
  if (v === null || v === undefined || v === '') return 0;
  const n = parseFloat(String(v).replace(/"/g, '').replace(/\./g, '').replace(',', '.').trim());
  return isNaN(n) ? 0 : n;
};

export default function ModalEntrenamientoIA({ abierto, onCerrar }) {
  const [resumen, setResumen] = useState(null);
  const [cargandoResumen, setCargandoResumen] = useState(false);
  const [procesando, setProcesando] = useState(false);
  const [progreso, setProgreso] = useState({ actual: 0, total: 0, texto: '' });

  const cargarResumen = async () => {
    setCargandoResumen(true);
    try {
      const res = await apiFetch('/api/corrugadora/entrenamiento/resumen');
      if (res.ok) {
        const data = await res.json();
        setResumen(data);
      }
    } catch (e) {
      console.error('Error cargando resumen IA:', e);
    } finally {
      setCargandoResumen(false);
    }
  };

  useEffect(() => {
    if (abierto) cargarResumen();
  }, [abierto]);

  if (!abierto) return null;

  const handleSubirProcusto = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProcesando(true);
    setProgreso({ actual: 0, total: 100, texto: `Leyendo ${file.name}...` });

    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const texto = String(ev.target.result || '').replace(/^\uFEFF/, '');
        const lineas = texto.split(/\r\n|\n/).filter((l) => l.trim());
        const idxHeader = lineas.findIndex((l) => {
          const low = l.toLowerCase();
          return low.includes('progr.') && low.includes('tramo') && low.includes('corrugado');
        });
        if (idxHeader < 0) {
          throw new Error('No se encontró la cabecera de Procusto (Progr.;Grupo;Tramo;Metros;Corrugado...).');
        }

        const filasValidas = [];
        for (let i = idxHeader + 1; i < lineas.length; i++) {
          const linea = lineas[i].trim();
          if (!linea || !/^\d+;/.test(linea)) continue;
          const c = parsearLineaCSV(linea);
          if (c.length < 15) continue;

          const progr = parseInt(c[0], 10);
          const grupo = parseInt(c[1], 10) || 1;
          const tramo = parseInt(c[2], 10);
          const metros = parseNumAR(c[3]);
          const clave = String(c[4] || '').replace(/"/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
          const bobina = Math.round(parseNumAR(c[5]));
          const pedido = parseInt(c[7], 10);
          const cliente = c[8] || '';
          const producto = c[9] || '';
          const trazados = c[10] || '';
          const salidas = parseNumAR(c[11]);
          const largo = parseNumAR(c[12]);
          const ancho = parseNumAR(c[13]);
          const programado = parseNumAR(c[14]);
          const fabricado = parseNumAR(c[15]);

          if (progr > 0 && tramo > 0 && pedido > 0 && bobina >= 1000 && ancho > 0 && salidas > 0) {
            filasValidas.push({
              progr_num: progr,
              grupo,
              tramo,
              metros,
              clave_material: clave,
              bobina_mm: bobina,
              pedido,
              cliente,
              producto,
              trazados,
              salidas,
              largo_mm: largo,
              ancho_mm: ancho,
              programado,
              fabricado
            });
          }
        }

        if (filasValidas.length === 0) {
          throw new Error('No se detectaron filas válidas de programación (Progr. > 0 y Bobina >= 1000 mm).');
        }

        const TAM_LOTE = 300;
        let enviadas = 0;
        for (let i = 0; i < filasValidas.length; i += TAM_LOTE) {
          const lote = filasValidas.slice(i, i + TAM_LOTE);
          setProgreso({
            actual: enviadas,
            total: filasValidas.length,
            texto: `Subiendo lote ${Math.floor(i / TAM_LOTE) + 1} de ${Math.ceil(filasValidas.length / TAM_LOTE)} (${enviadas.toLocaleString('es-AR')} / ${filasValidas.length.toLocaleString('es-AR')} pistas)...`
          });

          const res = await apiFetch('/api/corrugadora/entrenamiento/importar-procusto', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ filas: lote })
          });
          if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.error || 'Fallo subiendo lote a Railway');
          }
          enviadas += lote.length;
        }

        setProgreso({
          actual: filasValidas.length,
          total: filasValidas.length,
          texto: 'Minando patrones de cuchillas, bobinas dominantes y presupuesto de Trim...'
        });

        const resRec = await apiFetch('/api/corrugadora/entrenamiento/recalcular', { method: 'POST' });
        const dataRec = await resRec.json();
        if (!resRec.ok) throw new Error(dataRec.error || 'Error recalculando patrones');

        alert(`✅ ${dataRec.mensaje}\n\nPistas procesadas del archivo: ${filasValidas.length.toLocaleString('es-AR')}`);
        await cargarResumen();
      } catch (err) {
        alert('❌ ' + err.message);
      } finally {
        setProcesando(false);
        setProgreso({ actual: 0, total: 0, texto: '' });
        e.target.value = '';
      }
    };
    reader.readAsText(file, 'UTF-8');
  };

  const recalcularManual = async () => {
    setProcesando(true);
    setProgreso({ actual: 50, total: 100, texto: 'Recalculando conocimiento IA...' });
    try {
      const res = await apiFetch('/api/corrugadora/entrenamiento/recalcular', { method: 'POST' });
      const data = await res.json();
      alert(res.ok ? `✅ ${data.mensaje}` : `❌ ${data.error}`);
      await cargarResumen();
    } catch (e) {
      alert('❌ Error de conexión al recalcular.');
    } finally {
      setProcesando(false);
      setProgreso({ actual: 0, total: 0, texto: '' });
    }
  };

  const kpis = resumen?.kpis || { programas: 0, tramos: 0, metros_totales: 0, trim_global_pct: 0 };
  const pctBarra = progreso.total > 0 ? Math.min(100, Math.round((progreso.actual / progreso.total) * 100)) : 0;

  return (
    <div style={{
      position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.65)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '1rem'
    }}>
      <div style={{
        backgroundColor: '#fff', borderRadius: '12px', width: '100%', maxWidth: '1040px',
        maxHeight: '90vh', display: 'flex', flexDirection: 'column', boxShadow: '0 24px 50px rgba(0,0,0,0.3)'
      }}>
        <div style={{ padding: '14px 20px', borderBottom: '2px solid #4c1d95', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#faf5ff', borderRadius: '12px 12px 0 0' }}>
          <div>
            <h3 style={{ margin: 0, color: '#4c1d95' }}>🎓 Entrenamiento del Cerebro IA — Histórico Procusto</h3>
            <small style={{ color: '#64748b' }}>Subí exportaciones de programación manual de Procusto sin duplicar tramos: el motor aprende firmas de cuchillas, bobinas y topes reales de Trim.</small>
          </div>
          <button type="button" onClick={onCerrar} disabled={procesando} style={{ background: 'none', border: 'none', fontSize: '1.3rem', cursor: 'pointer', color: '#64748b' }}>✖</button>
        </div>

        <div style={{ padding: '16px 20px', overflowY: 'auto', flex: 1 }}>
          {/* ZONA DE CARGA */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', backgroundColor: '#f5f3ff', border: '2px dashed #7c3aed', borderRadius: '10px', padding: '14px 16px', marginBottom: '16px' }}>
            <div>
              <strong style={{ color: '#4c1d95', display: 'block', fontSize: '0.95rem' }}>📥 Alimentar Memoria Histórica (CSV de Procusto)</strong>
              <span style={{ fontSize: '0.8rem', color: '#475569' }}>Acepta archivos chicos o extensos (ej. <code>EJEMPLO_EXTENDIDO.csv</code>). Se cargan en lotes sin pisar tu cola activa.</span>
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <label style={{
                padding: '9px 16px', borderRadius: '8px', backgroundColor: procesando ? '#94a3b8' : '#7c3aed',
                color: '#fff', fontWeight: 'bold', cursor: procesando ? 'not-allowed' : 'pointer', fontSize: '0.86rem'
              }}>
                {procesando ? '⏳ Entrenando...' : '📂 Subir CSV de Procusto'}
                <input type="file" accept=".csv,.txt" disabled={procesando} onChange={handleSubirProcusto} style={{ display: 'none' }} />
              </label>
              <button
                type="button"
                disabled={procesando}
                onClick={recalcularManual}
                style={{ padding: '9px 12px', borderRadius: '8px', border: '1px solid #7c3aed', backgroundColor: '#fff', color: '#4c1d95', fontWeight: 'bold', cursor: 'pointer', fontSize: '0.82rem' }}
              >
                🔄 Recalcular
              </button>
            </div>
          </div>

          {procesando && (
            <div style={{ marginBottom: '16px', backgroundColor: '#eef2ff', border: '1px solid #818cf8', borderRadius: '8px', padding: '10px 14px' }}>
              <div style={{ fontSize: '0.82rem', fontWeight: 'bold', color: '#3730a3', marginBottom: '6px' }}>{progreso.texto}</div>
              <div style={{ width: '100%', height: '12px', backgroundColor: '#e0e7ff', borderRadius: '6px', overflow: 'hidden' }}>
                <div style={{ width: `${pctBarra}%`, height: '100%', backgroundColor: '#4f46e5', transition: 'width 0.2s' }} />
              </div>
            </div>
          )}

          {/* KPIs DE MEMORIA */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px', marginBottom: '16px' }}>
            <div style={{ backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '10px 14px' }}>
              <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 'bold' }}>PROGRAMAS ANALIZADOS</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 'bold', color: '#0f172a' }}>{Number(kpis.programas || 0).toLocaleString('es-AR')}</div>
            </div>
            <div style={{ backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '10px 14px' }}>
              <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 'bold' }}>TRAMOS HISTÓRICOS</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 'bold', color: '#4c1d95' }}>{Number(kpis.tramos || 0).toLocaleString('es-AR')}</div>
            </div>
            <div style={{ backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '10px 14px' }}>
              <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 'bold' }}>METROS APRENDIDOS</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 'bold', color: '#0369a1' }}>{Number(kpis.metros_totales || 0).toLocaleString('es-AR')} m</div>
            </div>
            <div style={{ backgroundColor: '#f0fdf4', border: '1px solid #86efac', borderRadius: '8px', padding: '10px 14px' }}>
              <div style={{ fontSize: '0.75rem', color: '#166534', fontWeight: 'bold' }}>TRIM GLOBAL REAL</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 'bold', color: '#15803d' }}>{Number(kpis.trim_global_pct || 0).toFixed(2)}%</div>
            </div>
          </div>

          {cargandoResumen ? (
            <p style={{ textAlign: 'center', color: '#64748b' }}>Consultando memoria en Railway...</p>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
              {/* PERFILES POR CLAVE */}
              <div>
                <h4 style={{ margin: '0 0 8px 0', color: '#0f172a', fontSize: '0.9rem' }}>📊 Top Claves Calibradas (Bobina &amp; Trim Real)</h4>
                <div style={{ maxHeight: '320px', overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#f1f5f9', textAlign: 'left' }}>
                        <th style={{ padding: '6px 8px' }}>Clave</th>
                        <th style={{ padding: '6px 6px', textAlign: 'right' }}>Tramos</th>
                        <th style={{ padding: '6px 6px', textAlign: 'center' }}>Bob. Dom.</th>
                        <th style={{ padding: '6px 6px', textAlign: 'right' }}>Trim / P90</th>
                        <th style={{ padding: '6px 6px', textAlign: 'center' }}>6-7 sal.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(resumen?.claves_aprendidas || []).length === 0 ? (
                        <tr><td colSpan="5" style={{ padding: '16px', textAlign: 'center', color: '#94a3b8' }}>Todavía no hay históricos cargados.</td></tr>
                      ) : (
                        resumen.claves_aprendidas.map((c) => (
                          <tr key={c.clave_material} style={{ borderTop: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '5px 8px', fontWeight: 'bold', color: '#4c1d95' }}>{c.clave_material}</td>
                            <td style={{ padding: '5px 6px', textAlign: 'right' }}>{c.tramos_analizados}</td>
                            <td style={{ padding: '5px 6px', textAlign: 'center', fontWeight: 'bold' }}>{c.bobina_dominante_mm} mm</td>
                            <td style={{ padding: '5px 6px', textAlign: 'right' }}>{c.trim_global_pct}% / {c.trim_p90_pct}%</td>
                            <td style={{ padding: '5px 6px', textAlign: 'center' }}>{c.tramos_reproceso_6_7 > 0 ? `✂️ ${c.tramos_reproceso_6_7}` : '-'}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* TOP COMBINACIONES GANADORAS */}
              <div>
                <h4 style={{ margin: '0 0 8px 0', color: '#0f172a', fontSize: '0.9rem' }}>🏆 Top Combinaciones de Cuchillas Aprendidas</h4>
                <div style={{ maxHeight: '320px', overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#f1f5f9', textAlign: 'left' }}>
                        <th style={{ padding: '6px 8px' }}>Bobina · Firma (mm×sal)</th>
                        <th style={{ padding: '6px 6px' }}>Clave</th>
                        <th style={{ padding: '6px 6px', textAlign: 'right' }}>Veces</th>
                        <th style={{ padding: '6px 6px', textAlign: 'right' }}>Trim</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(resumen?.top_firmas || []).length === 0 ? (
                        <tr><td colSpan="4" style={{ padding: '16px', textAlign: 'center', color: '#94a3b8' }}>Subí tu primer CSV para ver las firmas ganadoras.</td></tr>
                      ) : (
                        resumen.top_firmas.map((f) => (
                          <tr key={f.id} style={{ borderTop: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '5px 8px', fontWeight: 'bold' }}>
                              {f.bobina_mm}mm · {f.firma_medidas} {f.usa_reproceso_x2 ? '✂️' : ''}
                            </td>
                            <td style={{ padding: '5px 6px', color: '#475569' }}>{f.clave_material}</td>
                            <td style={{ padding: '5px 6px', textAlign: 'right', fontWeight: 'bold', color: '#15803d' }}>×{f.veces_usada}</td>
                            <td style={{ padding: '5px 6px', textAlign: 'right' }}>{f.trim_promedio_pct}%</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}