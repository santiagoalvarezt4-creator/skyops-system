/**
 * AeroGestión · Módulo de Generación de Reportes Parametrizables (/admin/reportes)
 */
(function () {
  document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('report-filters-form');
    const tipoSel = document.getElementById('rep_tipo');
    const periodoSel = document.getElementById('rep_periodo');
    const fechaIni = document.getElementById('rep_fecha_inicio');
    const fechaFin = document.getElementById('rep_fecha_fin');
    const personaSel = document.getElementById('rep_persona');
    const busquedaInp = document.getElementById('rep_busqueda');
    const baseSel = document.getElementById('rep_base');
    const estadoSel = document.getElementById('rep_estado');

    const summaryEl = document.getElementById('rep-summary-cards');
    const theadEl = document.getElementById('rep-results-thead');
    const tbodyEl = document.getElementById('rep-results-tbody');
    const emptyEl = document.getElementById('rep-empty-state');

    function escapeHtml(str) {
      const div = document.createElement('div');
      div.textContent = str == null ? '' : String(str);
      return div.innerHTML;
    }

    function formatIsoDate(d) {
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      return `${yyyy}-${mm}-${dd}`;
    }

    function syncPeriodDates() {
      const p = periodoSel.value;
      const today = new Date();
      if (p === 'semanal') {
        const start = new Date(today);
        start.setDate(start.getDate() - 7);
        fechaIni.value = formatIsoDate(start);
        fechaFin.value = formatIsoDate(today);
      } else if (p === 'quincenal') {
        const start = new Date(today);
        start.setDate(start.getDate() - 15);
        fechaIni.value = formatIsoDate(start);
        fechaFin.value = formatIsoDate(today);
      } else if (p === 'mensual') {
        const start = new Date(today);
        start.setDate(start.getDate() - 30);
        fechaIni.value = formatIsoDate(start);
        fechaFin.value = formatIsoDate(today);
      } else if (p === 'todos') {
        fechaIni.value = '';
        fechaFin.value = '';
      }
    }

    periodoSel?.addEventListener('change', syncPeriodDates);
    [fechaIni, fechaFin].forEach((el) => {
      el?.addEventListener('change', () => {
        if (fechaIni.value || fechaFin.value) periodoSel.value = 'personalizado';
      });
    });

    function renderSummary(cards = []) {
      summaryEl.innerHTML = cards
        .map(
          (c) => `
          <div class="col-sm-6 col-lg-3">
            <article class="stat-card h-100">
              <div class="overflow-hidden">
                <div class="stat-label">${escapeHtml(c.label)}</div>
                <div class="stat-value text-truncate" style="font-size: 1.45rem;" title="${escapeHtml(c.value)}">${escapeHtml(c.value)}</div>
                <small class="text-muted-aero">${escapeHtml(c.hint || '')}</small>
              </div>
              <div class="stat-icon ${escapeHtml(c.tone || '')}">
                <i class="bi ${escapeHtml(c.icon || 'bi-bar-chart')}"></i>
              </div>
            </article>
          </div>
        `
        )
        .join('');
    }

    function renderTable(tipo, rows = []) {
      const statusBadge = {
        PROGRAMADO: 'status-info',
        EN_VUELO: 'status-warn',
        COMPLETADO: 'status-ok',
        CANCELADO: 'status-bad',
        OPERATIVO: 'status-ok',
        EN_MANTENIMIENTO: 'status-warn',
        FUERA_SERVICIO: 'status-bad',
      };

      if (tipo === 'general') {
        theadEl.innerHTML = `
          <tr>
            <th>Vuelo</th>
            <th>Ruta</th>
            <th>Salida / Llegada</th>
            <th>Duración</th>
            <th>Aeronave</th>
            <th>Piloto y Cabina</th>
            <th>Estado</th>
          </tr>
        `;
        tbodyEl.innerHTML = rows
          .map(
            (r) => `
            <tr>
              <td class="fw-bold text-sky">${escapeHtml(r.codigo_vuelo)}</td>
              <td>
                <span class="fw-semibold">${escapeHtml(r.origen_iata)} → ${escapeHtml(r.destino_iata)}</span>
                <div class="small text-muted-aero">${escapeHtml(r.origen_ciudad)} a ${escapeHtml(r.destino_ciudad)}</div>
              </td>
              <td>
                <div class="fw-semibold">${escapeHtml(r.fecha_salida)} · ${escapeHtml(r.hora_salida)}</div>
                <small class="text-muted-aero">Llegada: ${escapeHtml(r.fecha_llegada)} ${escapeHtml(r.hora_llegada)}</small>
              </td>
              <td class="fw-semibold">${escapeHtml(r.duracion_horas)} h</td>
              <td>
                <div class="fw-semibold">${escapeHtml(r.matricula)}</div>
                <small class="text-muted-aero">${escapeHtml(r.modelo)}</small>
              </td>
              <td>
                <div class="fw-semibold">${escapeHtml(r.piloto_nombre)}</div>
                <small class="text-muted-aero">${escapeHtml(r.licencia_numero)} · ${Number(r.total_tripulantes || 0)} trip.</small>
              </td>
              <td><span class="status ${statusBadge[r.estado] || 'status-info'}">${escapeHtml(r.estado.replace(/_/g, ' '))}</span></td>
            </tr>
          `
          )
          .join('');
      } else if (tipo === 'top_pilotos') {
        theadEl.innerHTML = `
          <tr>
            <th>#</th>
            <th>Piloto</th>
            <th>Cédula</th>
            <th>Licencia</th>
            <th>Base Regreso</th>
            <th>Vuelos (Periodo / Comp.)</th>
            <th class="text-end">Horas Acumuladas</th>
          </tr>
        `;
        tbodyEl.innerHTML = rows
          .map(
            (r, idx) => `
            <tr>
              <td class="fw-bold text-sky">#${idx + 1}</td>
              <td class="fw-semibold">${escapeHtml(r.piloto_nombre)}</td>
              <td>${escapeHtml(r.cedula_identidad)}</td>
              <td><span class="role-badge role-admin">${escapeHtml(r.licencia_numero)}</span></td>
              <td><span class="base-badge">${escapeHtml(r.base_iata)} · ${escapeHtml(r.base_ciudad)}</span></td>
              <td>${Number(r.vuelos_periodo || 0)} vuelos (${Number(r.vuelos_completados || 0)} comp.)</td>
              <td class="text-end fw-bold text-sky">${Number(r.horas_vuelo || 0).toLocaleString('es-CO')} h</td>
            </tr>
          `
          )
          .join('');
      } else if (tipo === 'top_aviones') {
        theadEl.innerHTML = `
          <tr>
            <th>#</th>
            <th>Matrícula</th>
            <th>Modelo</th>
            <th>Capacidad</th>
            <th>Base Asignada</th>
            <th>Estado</th>
            <th>Horas Operadas</th>
            <th class="text-end">Total Vuelos</th>
          </tr>
        `;
        tbodyEl.innerHTML = rows
          .map(
            (r, idx) => `
            <tr>
              <td class="fw-bold text-sky">#${idx + 1}</td>
              <td class="fw-bold">${escapeHtml(r.matricula)}</td>
              <td>${escapeHtml(r.modelo)}</td>
              <td>${escapeHtml(r.capacidad_asientos)} pax</td>
              <td><span class="base-badge">${escapeHtml(r.base_iata)} · ${escapeHtml(r.base_ciudad)}</span></td>
              <td><span class="status ${statusBadge[r.estado] || 'status-info'}">${escapeHtml(r.estado.replace(/_/g, ' '))}</span></td>
              <td class="fw-semibold">${Number(r.horas_operadas || 0)} h</td>
              <td class="text-end fw-bold text-sky">${Number(r.total_vuelos || 0)} (${Number(r.vuelos_completados || 0)} comp.)</td>
            </tr>
          `
          )
          .join('');
      } else if (tipo === 'top_rutas') {
        theadEl.innerHTML = `
          <tr>
            <th>#</th>
            <th>Ruta Aérea (IATA)</th>
            <th>Ciudad Origen</th>
            <th>Ciudad Destino</th>
            <th>Vuelos Completados</th>
            <th>Horas Totales</th>
            <th class="text-end">Frecuencia Total</th>
          </tr>
        `;
        tbodyEl.innerHTML = rows
          .map(
            (r, idx) => `
            <tr>
              <td class="fw-bold text-sky">#${idx + 1}</td>
              <td><span class="route-pill">${escapeHtml(r.origen_iata)}<span class="line"><i class="bi bi-airplane-fill"></i></span>${escapeHtml(r.destino_iata)}</span></td>
              <td>${escapeHtml(r.origen_ciudad)}</td>
              <td>${escapeHtml(r.destino_ciudad)}</td>
              <td><span class="status status-ok">${Number(r.vuelos_completados || 0)}</span></td>
              <td>${Number(r.horas_totales || 0)} h</td>
              <td class="text-end fw-bold text-sky">${Number(r.total_vuelos || 0)} vuelos</td>
            </tr>
          `
          )
          .join('');
      }

      emptyEl.classList.toggle('d-none', rows.length > 0);
      document.getElementById('rep-footer-count').textContent = `${rows.length} registro${rows.length === 1 ? '' : 's'} mostrado${rows.length === 1 ? '' : 's'}`;
    }

    async function fetchAndRenderReport({ notifyUser = false } = {}) {
      if (fechaIni.value && fechaFin.value && fechaFin.value < fechaIni.value) {
        return window.notify({
          icon: 'warning',
          title: 'Rango de fechas inválido',
          text: 'La fecha de fin no puede ser anterior a la fecha de inicio.',
        });
      }

      const params = new URLSearchParams({
        tipo: tipoSel.value,
        periodo: periodoSel.value,
        fecha_inicio: fechaIni.value,
        fecha_fin: fechaFin.value,
        id_persona: personaSel.value,
        busqueda: busquedaInp.value.trim(),
        id_base: baseSel.value,
        estado: estadoSel.value,
      });

      const btn = document.getElementById('btn-generate-report');
      const originalHtml = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Generando...';

      try {
        const res = await fetch(`/api/reportes?${params.toString()}`, {
          headers: { Accept: 'application/json' },
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          return window.notify({ icon: 'error', title: 'Error', text: data.message || 'No se pudo generar el informe.' });
        }

        document.getElementById('rep-out-title').textContent = data.meta.titulo;
        document.getElementById('rep-out-date').textContent = data.meta.generado_en;
        document.getElementById('rep-out-period').textContent = data.meta.periodo_label;
        document.getElementById('rep-out-range').textContent =
          `${data.meta.fecha_inicio} a ${data.meta.fecha_fin} · Estado: ${data.meta.estado}`;

        renderSummary(data.summary);
        renderTable(data.meta.tipo, data.rows);

        if (notifyUser) {
          window.notify({
            icon: 'success',
            title: 'Informe actualizado',
            text: `Se procesaron ${data.rows.length} registro(s).`,
            toast: true,
          });
        }
      } catch (err) {
        window.notify({ icon: 'error', title: 'Error de conexión', text: 'No se pudo consultar el servidor de reportes.' });
      } finally {
        btn.disabled = false;
        btn.innerHTML = originalHtml;
      }
    }

    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      fetchAndRenderReport({ notifyUser: true });
    });

    document.getElementById('btn-reset-report')?.addEventListener('click', () => {
      form.reset();
      fetchAndRenderReport({ notifyUser: true });
    });

    document.getElementById('btn-print-report')?.addEventListener('click', () => {
      window.print();
    });

    // Carga inicial automática del informe general
    fetchAndRenderReport({ notifyUser: false });
  });
})();
