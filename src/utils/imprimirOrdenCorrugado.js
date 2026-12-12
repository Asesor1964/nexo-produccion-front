// Genera el documento físico A4 "ORDEN DE CORRUGADO - COMBINACIONES PROGRAMADAS"
export function imprimirOrdenesCorrugado(tiradasInput, stockPapeles = []) {
  const tiradas = Array.isArray(tiradasInput) ? tiradasInput : [tiradasInput];
  if (tiradas.length === 0) return;

  const fechaHoy = new Date().toLocaleString('es-AR', {    
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });

  const deducirOndaPorClave = (claveStr, recObj = {}) => {
    if (recObj?.onda) return String(recObj.onda).trim().toUpperCase();
    const baseClave = String(claveStr || '').trim().toUpperCase().split(/\s+/)[0];
    if (baseClave === 'TSFAZ' || baseClave.startsWith('TSF')) return 'SF';
    const letra3 = baseClave.length >= 3 ? baseClave[2] : '';
    if (letra3 === 'Z') return 'CB';
    if (letra3 === 'Y') return 'CE';
    if (letra3 === 'B') return 'B';
    if (letra3 === 'E') return 'E';
    if (letra3 === 'C') return 'C';
    return recObj?.es_doble_onda ? 'CB' : 'C';
  };

  const obtenerFactorOnda = (ondaStr, puesto) => {
    const o = String(ondaStr || 'C').trim().toUpperCase();
    if (o === 'E') return 1.27;
    if (o === 'B') return 1.36;
    if (o === 'CE') {
      return (puesto === 'onda_2' || puesto === 'onda_refuerzo') ? 1.27 : 1.42;
    }
    if (o === 'CB' || o === 'BC') {
      return (puesto === 'onda_2' || puesto === 'onda_refuerzo') ? 1.36 : 1.42;
    }
    return 1.42; // Onda C y Simple Faz (SF)
  };

  // Busca datos reales en stockPapeles a partir de un código oficial guardado en Matriz Claves
  const buscarPapelOficialEnStock = (codigoIdeal, anchoMm) => {
    if (!codigoIdeal || !Array.isArray(stockPapeles) || stockPapeles.length === 0) return null;
    const cod = String(codigoIdeal).trim().toUpperCase();
    const anchoNum = Number(anchoMm) || 0;

    const exactoAncho = stockPapeles.find(
      (p) => String(p.codigo || '').trim().toUpperCase() === cod && Number(p.ancho_mm) === anchoNum
    );
    if (exactoAncho) return exactoAncho;

    return stockPapeles.find((p) => String(p.codigo || '').trim().toUpperCase() === cod) || null;
  };

  const buscarOpcionesStock = (anchoMm, esOnda, gramajeObjetivo) => {
    if (!Array.isArray(stockPapeles) || stockPapeles.length === 0) return [];
    const anchoNum = Number(anchoMm) || 0;
    const grObj = Number(gramajeObjetivo) || 0;

    return stockPapeles
      .filter((p) => {
        if ((Number(p.stock_kg) || 0) <= 0) return false;
        const anchoPapel = Number(p.ancho_mm) || 0;
        if (anchoNum > 0 && anchoPapel > 0 && anchoPapel !== anchoNum) return false;

        const txt = `${p.codigo || ''} ${p.nombre || ''} ${p.tipo_papel || p.tipo || ''}`.toUpperCase();
        const pareceOnda =
          /^(O|OE|ON|S)\d/.test(p.codigo || '') ||
          txt.includes('ONDA') ||
          txt.includes('MEDIUM') ||
          txt.includes('FLUT') ||
          txt.includes('SEMIQ');
        return esOnda ? pareceOnda : !pareceOnda;
      })
      .sort((a, b) => {
        if (grObj > 0) {
          const difA = Math.abs((Number(a.gramaje) || 0) - grObj);
          const difB = Math.abs((Number(b.gramaje) || 0) - grObj);
          if (difA !== difB) return difA - difB;
        }
        return (Number(b.stock_kg) || 0) - (Number(a.stock_kg) || 0);
      })
      .slice(0, 2);
  };

  const renderOpcionesChofer = (c) => {
    if (c.codigo !== 'RECETA') return '';
    const opciones = buscarOpcionesStock(c.ancho, c.esOnda, c.gramaje);
    const items = opciones
      .map((op) => {
        const bobs = Number(op.cantidad_bobinas) > 0 ? ` (${op.cantidad_bobinas}b)` : '';
        return `<span>&#9744; <strong>${op.codigo}</strong> ${op.nombre || ''}${bobs}</span>`;
      })
      .join('');

    return `
      <div class="opciones-chofer">
        ${items}
        <span>&#9744; Otro: ____________</span>
      </div>
    `;
  };

  const construirCaras = (prog) => {
    const asig = prog.portabobinas_asignados || {};
    const rec = prog.receta || {};
    const anchoBobina = Number(prog.ancho_bobina_mm) || 0;
    const ondaEfectiva = deducirOndaPorClave(prog.clave_material, rec);

    const esSF = ondaEfectiva === 'SF';
    const esDoble = Boolean(
      !esSF && (
        rec.es_doble_onda ||
        ondaEfectiva === 'CB' ||
        ondaEfectiva === 'CE' ||
        asig.entretapa?.codigo ||
        asig.onda_2?.codigo
      )
    );
    const esDualArch = Boolean(rec.es_dual_arch || asig.onda_refuerzo?.codigo);

    const ectObjetivo =
      (Number(rec.liner_ext_rct) || 0) +
      (Number(rec.onda1_cct) || 0) +
      (Number(rec.liner_int_rct) || 0) +
      (Number(rec.onda2_cct) || 0) +
      (Number(rec.entretapa_rct) || 0);

    const puestosBase = [
      ...(!esSF
        ? [{ key: 'liner_ext', rol: 'Liner Ext', esOnda: false, esDual: false, fallbackNom: rec.liner_ext_ideal, fallbackGr: rec.liner_ext_gramaje }]
        : []),
      { key: 'onda_1', rol: 'Onda 1', esOnda: true, esDual: false, fallbackNom: rec.medium_ideal, fallbackGr: rec.onda1_gramaje },
      ...(!esDoble && esDualArch
        ? [{ key: 'onda_refuerzo', rol: '⚡ Ref. Onda 1 (Dual Arch)', esOnda: true, esDual: true, fallbackNom: rec.onda_refuerzo_ideal, fallbackGr: 0 }]
        : []),
      ...(esDoble
        ? [
            { key: 'entretapa', rol: 'Entretapa', esOnda: false, esDual: false, fallbackNom: rec.entretapa_ideal, fallbackGr: rec.entretapa_gramaje },
            { key: 'onda_2', rol: 'Onda 2', esOnda: true, esDual: false, fallbackNom: rec.onda2_ideal, fallbackGr: rec.onda2_gramaje },
            ...(esDualArch
              ? [{ key: 'onda_refuerzo', rol: '⚡ Ref. Onda 2 (Dual Arch)', esOnda: true, esDual: true, fallbackNom: rec.onda_refuerzo_ideal, fallbackGr: 0 }]
              : [])
          ]
        : []),
      { key: 'liner_int', rol: 'Liner Int', esOnda: false, esDual: false, fallbackNom: rec.liner_int_ideal, fallbackGr: rec.liner_int_gramaje }
    ];

    const puestos = puestosBase.map((p, i) => ({ ...p, cara: i + 1 }));
    const anchoM = anchoBobina / 1000;
    const metros = Number(prog.metros_lineales) || 0;

    return {
      esSF,
      esDoble,
      esDualArch,
      ondaEfectiva,
      ectObjetivo,
      caras: puestos.map((p) => {
        const info = asig[p.key] || {};
        const matchRecetaEnStock = !info.codigo ? buscarPapelOficialEnStock(p.fallbackNom, anchoBobina) : null;

        const codigo = info.codigo || matchRecetaEnStock?.codigo || 'RECETA';
        const gramaje = Number(info.gramaje) || Number(matchRecetaEnStock?.gramaje) || Number(p.fallbackGr) || 0;
        const factor = p.esOnda ? obtenerFactorOnda(ondaEfectiva, p.key) : 1;
        const kilos = Math.round(anchoM * metros * (gramaje / 1000) * factor);

        const nombreBase = info.nombre || matchRecetaEnStock?.nombre || p.fallbackNom || 'Según receta estándar';
        const fabricante = info.fabricante || matchRecetaEnStock?.fabricante || matchRecetaEnStock?.proveedor || '';
        const descripcion =
          fabricante && !nombreBase.toUpperCase().includes(fabricante.toUpperCase())
            ? `${nombreBase} (${fabricante})`
            : nombreBase;

        return {
          cara: p.cara,
          rol: p.rol,
          esOnda: p.esOnda,
          esDual: p.esDual,
          factor,
          codigo,
          gramaje,
          ancho: anchoBobina,
          descripcion,
          kilos
        };
      })
    };
  };

  const paginasHTML = tiradas
    .map((prog, idx) => {
      const { caras, esSF, esDoble, esDualArch, ondaEfectiva, ectObjetivo } = construirCaras(prog);
      const resumenPapeles = caras.map((c) => c.codigo).join(' - ');
      const pistas = Array.isArray(prog.pistas_detalle) ? prog.pistas_detalle : [];
      const metros = Math.round(Number(prog.metros_lineales) || 0);
      const anchoMm = Number(prog.ancho_bobina_mm) || 0;
      const m2Totales = Math.round((anchoMm / 1000) * metros);
      const kilosTotales =
        caras.reduce((acc, c) => acc + c.kilos, 0) || Math.round(Number(prog.consumo_estimado_kg) || 0);

      const claveUpper = String(prog.clave_material || '').toUpperCase();
      const esRH = /\bRH\b/.test(claveUpper);
      const prefijoOnda = esSF
        ? 'SIMPLE FAZ (SF)'
        : esDoble
          ? `DOBLE ONDA ${ondaEfectiva}`
          : `ONDA ${ondaEfectiva}`;
      const etiquetaConfig = `${prefijoOnda} · ${caras.length} PAPELES${esDualArch ? ' (DUAL ARCH)' : ''}`;

      const totalPlanchasCorte = pistas.reduce((acc, x) => acc + (Number(x.salidas) || 1), 0);
      let tirasDoblesPendientesPrint = Math.max(0, totalPlanchasCorte - 5);

      const filasPistas = pistas
        .map((p, pIdx) => {
          const salidas = Number(p.salidas) || 1;
          const cortes = p.largo_mm > 0 ? Math.floor((metros * 1000) / Number(p.largo_mm)) : 0;

          let tirasDobles = Number(p.tiras_dobles_reproceso) || 0;
          if (tirasDobles === 0 && p.reproceso_x2) {
            tirasDobles = Math.max(1, Math.floor(salidas / 2));
          } else if (tirasDobles === 0 && tirasDoblesPendientesPrint > 0 && salidas >= 2) {
            tirasDobles = Math.min(tirasDoblesPendientesPrint, Math.floor(salidas / 2));
            tirasDoblesPendientesPrint -= tirasDobles;
          }

          const esReproceso = tirasDobles > 0;
          const simples = Math.max(0, salidas - tirasDobles * 2);
          const anchoDoble = Number(p.ancho_mm || 0) * 2;
          const detalleSlitter = simples > 0
            ? `${simples}×${p.ancho_mm}mm + ${tirasDobles} doble de ${anchoDoble}mm`
            : `${tirasDobles} tira${tirasDobles > 1 ? 's' : ''} doble${tirasDobles > 1 ? 's' : ''} de ${anchoDoble}mm`;

          const planchas = Number(p.planchas_tirada) || cortes * salidas;
          const solicitadas = Number(p.planchas_necesarias || p.planchas_originales || p.cantidad_pendiente || 0);
          const trazRaw = String(p.trazados ?? '').trim();
          const trazTexto = trazRaw === '' ? '-' : trazRaw === '0' ? 'LISA (0)' : trazRaw.replace(/;\s*/g, ' - ');
          const notaReproceso = esReproceso
            ? `<br/><span style="font-size:9px;font-weight:bold;">✂️ REPROCESO ×2 (${detalleSlitter})</span>`
            : '';

          return `
            <tr class="fila-pista">
              <td><strong>${pIdx === 0 ? idx + 1 : ''}</strong></td>
              <td><strong>${p.numero_orden || ''}</strong></td>
              <td>
                <strong>${p.cliente || ''}</strong><br/>
                <span class="sub">${p.producto_descripcion || ''}</span>${notaReproceso}
              </td>
              <td class="num"><strong>${p.largo_mm || 0}</strong></td>
              <td class="num"><strong>${p.ancho_mm || 0}</strong></td>
              <td class="center"><strong>${trazTexto}</strong></td>
              <td class="num"><strong>${cortes} x ${salidas}${esReproceso ? ' (×2)' : ''}</strong></td>
              <td class="num col-solic"><strong>${solicitadas > 0 ? solicitadas.toLocaleString('es-AR') : '-'}</strong></td>
              <td class="num">${planchas.toLocaleString('es-AR')}</td>
              <td class="num">${planchas.toLocaleString('es-AR')}</td>
              <td class="num">${metros.toLocaleString('es-AR')}</td>
              <td class="num">${pIdx === 0 ? (prog.trim_mm || 0) : ''}</td>
            </tr>
          `;
        })
        .join('');

      const filasCaras = caras
        .map(
          (c, cIdx) => `
          <tr class="${c.esDual ? 'fila-dual' : ''}">
            <td>${cIdx === 0 ? `<strong>${prog.clave_material || ''}</strong>` : ''}</td>
            <td class="center"><strong>${c.cara}</strong></td>
            <td class="estacion">${c.rol}</td>
            <td><strong>${c.codigo}</strong></td>
            <td class="num">${c.gramaje || '-'}</td>
            <td class="num">${c.ancho}</td>
            <td>
              ${c.descripcion}
              ${renderOpcionesChofer(c)}
            </td>
            <td class="num"><strong>${c.kilos.toLocaleString('es-AR')}</strong></td>
          </tr>
        `
        )
        .join('');

      const filasParadas = Array.from({ length: 6 })
        .map(
          () => `
          <tr>
            <td>&nbsp;</td><td></td><td></td><td></td><td></td>
          </tr>
        `
        )
        .join('');

      return `
        <div class="hoja">
          <div class="top-bar">
            <div class="titulo-centro">
              <div class="t1">ORDEN DE CORRUGADO — DIMENSIONADO &amp; CORTE</div>
              <div class="t2">COMBINACIONES PROGRAMADAS</div>
            </div>
            <div class="meta-der">
              <div>Hoja ${idx + 1} / ${tiradas.length}</div>
              <div>${fechaHoy}</div>
            </div>
          </div>

          <table class="cabecera-grid">
            <tr>
              <td>Programa: <strong>${prog.codigo_tirada || prog.id}</strong></td>
              <td>Maquinista: _______________________</td>
              <td>Fecha: ____/____/____</td>
              <td>Turno: ________</td>
            </tr>
            <tr>
              <td>Material: <strong>${prog.clave_material || ''}</strong></td>
              <td>Bobina Madre: <strong>${anchoMm} mm</strong></td>
              <td colspan="2">
                <span class="badge-config">${etiquetaConfig}</span>
                ${ectObjetivo > 0 ? `<span class="badge-ect">🛡️ ECT Obj: ${ectObjetivo}</span>` : ''}
                ${esRH ? '<span class="badge-rh">💧 RH</span>' : ''}
              </td>
            </tr>
            <tr>
              <td colspan="4">Secuencia Portabobinas: <strong>${resumenPapeles}</strong></td>
            </tr>
          </table>

          ${
            prog.motivo_alternativa
              ? `<div class="nota-override"><strong>⚠️ NOTA PROGRAMACIÓN:</strong> ${prog.motivo_alternativa}</div>`
              : ''
          }

          <hr class="linea-gruesa"/>

          <table class="tabla-datos">
            <thead>
              <tr>
                <th style="width:34px;">N°<br/>Cmb</th>
                <th style="width:58px;">Pedido</th>
                <th>Cliente / Producto</th>
                <th class="num" style="width:48px;">Largo</th>
                <th class="num" style="width:48px;">Ancho</th>
                <th class="center" style="width:72px;">Trazados</th>
                <th class="num" style="width:72px;">Cortes</th>
             <th class="num" style="width:54px;">Solic.</th>
             <th class="num" style="width:58px;">Planchas</th>
                <th class="num" style="width:54px;">Metros</th>
                <th class="num" style="width:44px;">Ref<br/>mm</th>
              </tr>
            </thead>
            <tbody>
              ${filasPistas}
            </tbody>
          </table>

          <div class="horarios">
            <span>Hora Inicio: ____________</span>
            <span>Hora Fin: ____________</span>
            <span>Metros Reales: ____________ m</span>
          </div>

          <hr class="linea-gruesa"/>

          <table class="tabla-datos">
            <thead>
              <tr>
                <th style="width:88px;">Material</th>
                <th class="center" style="width:36px;">Cara</th>
                <th style="width:128px;">Estación</th>
                <th style="width:78px;">Código</th>
                <th class="num" style="width:40px;">Grs</th>
                <th class="num" style="width:48px;">Ancho</th>
                <th>Descripción / Fabricante (Selección Chofer)</th>
                <th class="num" style="width:56px;">Kilos</th>
              </tr>
            </thead>
            <tbody>
              ${filasCaras}
            </tbody>
          </table>

          <div class="totales-bar">
            <span><strong>Totales Corrida</strong></span>
            <span>Metros: <strong>${metros.toLocaleString('es-AR')} m</strong></span>
            <span>Superficie: <strong>${m2Totales.toLocaleString('es-AR')} m²</strong></span>
            <span>Consumo Estimado: <strong>${kilosTotales.toLocaleString('es-AR')} Kg</strong></span>
          </div>

          <div class="seccion-paradas">
            <div class="paradas-titulo">PARADAS / NOVEDADES DE MÁQUINA</div>
            <table class="tabla-paradas">
              <thead>
                <tr>
                  <th style="width:55px;">Cod</th>
                  <th style="width:70px;">Desde</th>
                  <th style="width:70px;">Hasta</th>
                  <th style="width:60px;">Mins</th>
                  <th>Observaciones</th>
                </tr>
              </thead>
              <tbody>
                ${filasParadas}
              </tbody>
            </table>
          </div>
          <div class="firma-autor">
            NEXO Producción · Desarrollado por Sergio Enrique Sanchez, 1964
          </div>
        </div>
      `;
    })
    .join('');

  const html = `
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="utf-8" />
      <title>Orden de Corrugado - NEXO Producción</title>
      <style>
        @page { size: A4 portrait; margin: 10mm; }
        body { font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #000; margin: 0; padding: 0; }
        .hoja { page-break-after: always; display: flex; flex-direction: column; min-height: 270mm; box-sizing: border-box; }
        .hoja:last-child { page-break-after: auto; }
        .top-bar { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 8px; }
        .titulo-centro { flex: 1; text-align: center; }
        .t1 { font-size: 14.5px; font-weight: bold; letter-spacing: 0.5px; }
        .t2 { font-size: 11.5px; font-weight: bold; margin-top: 2px; }
        .meta-der { text-align: right; font-size: 10.5px; min-width: 110px; }
        .cabecera-grid { width: 100%; border-collapse: collapse; margin-bottom: 4px; }
        .cabecera-grid td { padding: 3px 4px; font-size: 11px; }
        .badge-config { display: inline-block; border: 1.5px solid #000; padding: 1px 7px; font-weight: bold; font-size: 10px; border-radius: 3px; }
        .badge-ect { display: inline-block; border: 1.5px solid #92400e; background: #fef3c7; padding: 1px 7px; font-weight: bold; font-size: 10px; border-radius: 3px; margin-left: 5px; }
        .badge-rh { display: inline-block; border: 1.5px solid #000; background: #e2e8f0; padding: 1px 7px; font-weight: bold; font-size: 10px; border-radius: 3px; margin-left: 5px; }
        .nota-override { border: 1px solid #000; background: #f8fafc; padding: 4px 8px; font-size: 10px; margin: 4px 0; }
        .linea-gruesa { border: none; border-top: 2px solid #000; margin: 6px 0; }
        .tabla-datos { width: 100%; border-collapse: collapse; margin-bottom: 6px; }
        .tabla-datos th { border-bottom: 1.5px solid #000; padding: 4px 3px; text-align: left; font-size: 10.5px; }
        .tabla-datos td { padding: 4px 3px; vertical-align: top; border-bottom: 1px dashed #cbd5e1; }
        .fila-dual td { background: #f3e8ff; font-weight: bold; border-top: 1px solid #9333ea; border-bottom: 1px solid #9333ea; }
        .estacion { font-size: 10px; font-weight: bold; }
        .sub { font-size: 10px; color: #333; }
        .num { text-align: right !important; }
        .col-solic { background: #e2e8f0; font-weight: bold; }
        .center { text-align: center !important; }
        .opciones-chofer { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 2px; font-size: 9px; color: #334155; }
        .horarios { display: flex; justify-content: space-between; gap: 16px; margin: 8px 0 4px; font-size: 11px; }
        .totales-bar { display: flex; justify-content: space-between; border-top: 2px solid #000; border-bottom: 2px solid #000; padding: 5px 6px; margin-top: 4px; font-size: 11.5px; }
        .seccion-paradas { margin-top: auto; padding-top: 12px; }
        .paradas-titulo { font-weight: bold; margin-bottom: 4px; font-size: 11px; }
        .tabla-paradas { width: 100%; border-collapse: collapse; }
        .tabla-paradas th, .tabla-paradas td { border: 1px solid #000; padding: 3px; height: 20px; text-align: center; font-size: 10.5px; }
        .firma-autor { margin-top: 6px; text-align: right; font-size: 9px; color: #555; border-top: 1px solid #cbd5e1; padding-top: 3px; }
      </style>
    </head>
    <body>
      ${paginasHTML}
      <script>
        window.onload = function() { window.print(); };
      </script>
    </body>
    </html>
  `;

  const win = window.open('', '_blank', 'width=900,height=750');
  if (!win) {
    alert('⚠️ Habilitá las ventanas emergentes (pop-ups) para imprimir la Orden de Corrugado.');
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
}