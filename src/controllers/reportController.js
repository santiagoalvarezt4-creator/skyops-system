const pool = require('../config/database');

const REPORT_TITLES = {
  general: 'Informe General de Operaciones y Vuelos',
  top_pilotos: 'Top 10 Pilotos con Mayor Acumulado de Horas de Vuelo',
  top_aviones: 'Top 10 Aeronaves con Mayor Actividad Operativa',
  top_rutas: 'Top 10 Rutas Aéreas Más Frecuentes',
};

const PERIOD_LABELS = {
  todos: 'Todos los periodos',
  semanal: 'Semanal (últimos 7 días)',
  quincenal: 'Quincenal (últimos 15 días)',
  mensual: 'Mensual (últimos 30 días)',
  personalizado: 'Rango personalizado',
};

function formatIsoDate(d) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function resolveDateRange(periodo, fechaInicio, fechaFin) {
  const today = new Date();
  const endDefault = formatIsoDate(today);

  if (periodo === 'semanal') {
    const start = new Date(today);
    start.setDate(start.getDate() - 7);
    return { startDate: formatIsoDate(start), endDate: endDefault };
  }
  if (periodo === 'quincenal') {
    const start = new Date(today);
    start.setDate(start.getDate() - 15);
    return { startDate: formatIsoDate(start), endDate: endDefault };
  }
  if (periodo === 'mensual') {
    const start = new Date(today);
    start.setDate(start.getDate() - 30);
    return { startDate: formatIsoDate(start), endDate: endDefault };
  }
  if (periodo === 'personalizado' || fechaInicio || fechaFin) {
    return {
      startDate: /^\d{4}-\d{2}-\d{2}$/.test(fechaInicio || '') ? fechaInicio : null,
      endDate: /^\d{4}-\d{2}-\d{2}$/.test(fechaFin || '') ? fechaFin : null,
    };
  }
  return { startDate: null, endDate: null };
}

/* ==========================================================================
   GET /admin/reportes
   Renderiza la vista del módulo de reportes parametrizables.
   ========================================================================== */
exports.showReportsPage = async (req, res) => {
  const [[bases], [personas]] = await Promise.all([
    pool.query('SELECT id_base, codigo_iata, nombre_ciudad FROM bases ORDER BY codigo_iata ASC'),
    pool.query(
      `SELECT p.id_persona, p.cedula_identidad, p.nombres, p.apellidos,
              r.nombre AS rol,
              (pl.id_persona IS NOT NULL) AS es_piloto,
              (tr.id_persona IS NOT NULL) AS es_tripulante
         FROM personas p
         LEFT JOIN usuarios u    ON u.id_persona  = p.id_persona
         LEFT JOIN roles r       ON r.id_rol      = u.id_rol
         LEFT JOIN pilotos pl    ON pl.id_persona = p.id_persona
         LEFT JOIN tripulantes tr ON tr.id_persona = p.id_persona
        ORDER BY p.nombres ASC, p.apellidos ASC`
    ),
  ]);

  res.render('admin/reportes', {
    title: 'Reportes e Informes',
    activePage: 'reportes',
    bases,
    personas,
  });
};

/* ==========================================================================
   GET /api/reportes
   Genera informes parametrizables en JSON según tipo y filtros combinables.
   ========================================================================== */
exports.generateReport = async (req, res) => {
  const tipo = REPORT_TITLES[req.query.tipo] ? req.query.tipo : 'general';
  const periodo = PERIOD_LABELS[req.query.periodo] ? req.query.periodo : 'todos';
  const { startDate, endDate } = resolveDateRange(periodo, req.query.fecha_inicio, req.query.fecha_fin);
  const idPersona = req.query.id_persona && /^\d+$/.test(req.query.id_persona) ? Number(req.query.id_persona) : null;
  const busqueda = typeof req.query.busqueda === 'string' ? req.query.busqueda.trim() : '';
  const idBase = req.query.id_base && /^\d+$/.test(req.query.id_base) ? Number(req.query.id_base) : null;
  const estado = ['PROGRAMADO', 'EN_VUELO', 'COMPLETADO', 'CANCELADO'].includes((req.query.estado || '').toUpperCase())
    ? req.query.estado.toUpperCase()
    : '';

  // Construcción dinámica de filtros de vuelos
  const where = [];
  const params = [];

  if (startDate) {
    where.push('v.fecha_salida >= ?');
    params.push(startDate);
  }
  if (endDate) {
    where.push('v.fecha_salida <= ?');
    params.push(endDate);
  }
  if (idBase) {
    where.push('(v.id_origen = ? OR v.id_destino = ?)');
    params.push(idBase, idBase);
  }
  if (estado) {
    where.push('v.estado = ?');
    params.push(estado);
  }
  if (idPersona) {
    where.push(
      `(v.id_piloto = ? OR EXISTS (SELECT 1 FROM asignacion_tripulacion atf WHERE atf.id_vuelo = v.id_vuelo AND atf.id_tripulante = ?))`
    );
    params.push(idPersona, idPersona);
  }
  if (busqueda) {
    const like = `%${busqueda}%`;
    where.push(
      `(pp.nombres LIKE ? OR pp.apellidos LIKE ? OR CONCAT(pp.nombres, ' ', pp.apellidos) LIKE ? OR pp.cedula_identidad LIKE ?
        OR v.codigo_vuelo LIKE ?
        OR EXISTS (
             SELECT 1 FROM asignacion_tripulacion atb
             JOIN personas pt ON pt.id_persona = atb.id_tripulante
            WHERE atb.id_vuelo = v.id_vuelo
              AND (pt.nombres LIKE ? OR pt.apellidos LIKE ? OR CONCAT(pt.nombres, ' ', pt.apellidos) LIKE ? OR pt.cedula_identidad LIKE ?)
           ))`
    );
    params.push(like, like, like, like, like, like, like, like, like);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  let rows = [];
  let summary = [];

  if (tipo === 'general') {
    const [result] = await pool.query(
      `SELECT v.id_vuelo,
              v.codigo_vuelo,
              o.codigo_iata AS origen_iata,
              o.nombre_ciudad AS origen_ciudad,
              d.codigo_iata AS destino_iata,
              d.nombre_ciudad AS destino_ciudad,
              DATE_FORMAT(v.fecha_salida, '%d/%m/%Y') AS fecha_salida,
              TIME_FORMAT(v.hora_salida, '%H:%i')     AS hora_salida,
              DATE_FORMAT(v.fecha_llegada, '%d/%m/%Y') AS fecha_llegada,
              TIME_FORMAT(v.hora_llegada, '%H:%i')    AS hora_llegada,
              GREATEST(1, ROUND(TIMESTAMPDIFF(MINUTE, CONCAT(v.fecha_salida, ' ', v.hora_salida), CONCAT(v.fecha_llegada, ' ', v.hora_llegada)) / 60)) AS duracion_horas,
              a.matricula,
              a.modelo,
              CONCAT(pp.nombres, ' ', pp.apellidos) AS piloto_nombre,
              pl.licencia_numero,
              v.estado,
              (SELECT COUNT(*) FROM asignacion_tripulacion atc WHERE atc.id_vuelo = v.id_vuelo) AS total_tripulantes
         FROM vuelos v
         JOIN bases o    ON o.id_base     = v.id_origen
         JOIN bases d    ON d.id_base     = v.id_destino
         JOIN aviones a  ON a.id_avion    = v.id_avion
         JOIN pilotos pl ON pl.id_persona = v.id_piloto
         JOIN personas pp ON pp.id_persona = pl.id_persona
         ${whereSql}
        ORDER BY v.fecha_salida DESC, v.hora_salida DESC`,
      params
    );
    rows = result;
    const totalVuelos = rows.length;
    const completados = rows.filter((r) => r.estado === 'COMPLETADO').length;
    const programados = rows.filter((r) => r.estado === 'PROGRAMADO' || r.estado === 'EN_VUELO').length;
    const horasTotales = rows.reduce((acc, r) => acc + Number(r.duracion_horas || 0), 0);

    summary = [
      { label: 'Total de Vuelos', value: totalVuelos, hint: 'Operaciones en el filtro', icon: 'bi-airplane-fill', tone: '' },
      { label: 'Vuelos Completados', value: completados, hint: 'Operaciones finalizadas', icon: 'bi-check-circle-fill', tone: 'emerald' },
      { label: 'Programados / En Vuelo', value: programados, hint: 'Operaciones activas', icon: 'bi-clock-fill', tone: 'amber' },
      { label: 'Horas de Operación', value: `${horasTotales} h`, hint: 'Duración total estimada', icon: 'bi-speedometer2', tone: 'navy' },
    ];
  } else if (tipo === 'top_pilotos') {
    const pWhere = [];
    const pParams = [];
    if (idPersona) {
      pWhere.push('pl.id_persona = ?');
      pParams.push(idPersona);
    }
    if (idBase) {
      pWhere.push('(p.id_base_regreso = ? OR EXISTS (SELECT 1 FROM vuelos vb WHERE vb.id_piloto = pl.id_persona AND (vb.id_origen = ? OR vb.id_destino = ?)))');
      pParams.push(idBase, idBase, idBase);
    }
    if (busqueda) {
      const like = `%${busqueda}%`;
      pWhere.push("(p.nombres LIKE ? OR p.apellidos LIKE ? OR CONCAT(p.nombres, ' ', p.apellidos) LIKE ? OR p.cedula_identidad LIKE ? OR pl.licencia_numero LIKE ?)");
      pParams.push(like, like, like, like, like);
    }

    const vJoinConds = ['v.id_piloto = pl.id_persona'];
    const vJoinParams = [];
    if (startDate) {
      vJoinConds.push('v.fecha_salida >= ?');
      vJoinParams.push(startDate);
    }
    if (endDate) {
      vJoinConds.push('v.fecha_salida <= ?');
      vJoinParams.push(endDate);
    }
    if (estado) {
      vJoinConds.push('v.estado = ?');
      vJoinParams.push(estado);
    }
    if (idBase) {
      vJoinConds.push('(v.id_origen = ? OR v.id_destino = ?)');
      vJoinParams.push(idBase, idBase);
    }

    const pWhereSql = pWhere.length ? `WHERE ${pWhere.join(' AND ')}` : '';

    const [result] = await pool.query(
      `SELECT pl.id_persona,
              CONCAT(p.nombres, ' ', p.apellidos) AS piloto_nombre,
              p.cedula_identidad,
              pl.licencia_numero,
              pl.horas_vuelo,
              b.codigo_iata AS base_iata,
              b.nombre_ciudad AS base_ciudad,
              COUNT(v.id_vuelo) AS vuelos_periodo,
              SUM(CASE WHEN v.estado = 'COMPLETADO' THEN 1 ELSE 0 END) AS vuelos_completados
         FROM pilotos pl
         JOIN personas p ON p.id_persona = pl.id_persona
         JOIN bases b    ON b.id_base    = p.id_base_regreso
         LEFT JOIN vuelos v ON ${vJoinConds.join(' AND ')}
         ${pWhereSql}
        GROUP BY pl.id_persona, p.nombres, p.apellidos, p.cedula_identidad, pl.licencia_numero, pl.horas_vuelo, b.codigo_iata, b.nombre_ciudad
        ORDER BY pl.horas_vuelo DESC, vuelos_periodo DESC
        LIMIT 10`,
      [...vJoinParams, ...pParams]
    );
    rows = result;
    const sumHoras = rows.reduce((acc, r) => acc + Number(r.horas_vuelo || 0), 0);
    const sumVuelos = rows.reduce((acc, r) => acc + Number(r.vuelos_periodo || 0), 0);
    const lider = rows[0] ? rows[0].piloto_nombre : 'N/A';

    summary = [
      { label: 'Pilotos en Ranking', value: rows.length, hint: 'Top 10 por horas acumuladas', icon: 'bi-trophy-fill', tone: 'amber' },
      { label: 'Horas Acumuladas', value: `${sumHoras.toLocaleString('es-CO')} h`, hint: 'Suma del Top 10', icon: 'bi-clock-history', tone: '' },
      { label: 'Vuelos en Periodo', value: sumVuelos, hint: 'Operaciones filtradas', icon: 'bi-airplane-fill', tone: 'emerald' },
      { label: 'Piloto Líder', value: lider, hint: rows[0] ? `${Number(rows[0].horas_vuelo).toLocaleString('es-CO')} h` : 'Sin datos', icon: 'bi-person-badge-fill', tone: 'navy' },
    ];
  } else if (tipo === 'top_aviones') {
    const [result] = await pool.query(
      `SELECT a.id_avion,
              a.matricula,
              a.modelo,
              a.capacidad_asientos,
              a.estado,
              b.codigo_iata AS base_iata,
              b.nombre_ciudad AS base_ciudad,
              COUNT(v.id_vuelo) AS total_vuelos,
              SUM(CASE WHEN v.estado = 'COMPLETADO' THEN 1 ELSE 0 END) AS vuelos_completados,
              COALESCE(SUM(GREATEST(1, ROUND(TIMESTAMPDIFF(MINUTE, CONCAT(v.fecha_salida, ' ', v.hora_salida), CONCAT(v.fecha_llegada, ' ', v.hora_llegada)) / 60))), 0) AS horas_operadas
         FROM vuelos v
         JOIN aviones a   ON a.id_avion    = v.id_avion
         JOIN bases b     ON b.id_base     = a.id_base_asignada
         JOIN pilotos pl  ON pl.id_persona = v.id_piloto
         JOIN personas pp ON pp.id_persona = pl.id_persona
         ${whereSql}
        GROUP BY a.id_avion, a.matricula, a.modelo, a.capacidad_asientos, a.estado, b.codigo_iata, b.nombre_ciudad
        ORDER BY total_vuelos DESC, horas_operadas DESC
        LIMIT 10`,
      params
    );
    rows = result;
    const sumVuelos = rows.reduce((acc, r) => acc + Number(r.total_vuelos || 0), 0);
    const sumHoras = rows.reduce((acc, r) => acc + Number(r.horas_operadas || 0), 0);
    const topAvion = rows[0] ? rows[0].matricula : 'N/A';

    summary = [
      { label: 'Aeronaves en Ranking', value: rows.length, hint: 'Flota con actividad registrada', icon: 'bi-airplane-engines-fill', tone: '' },
      { label: 'Total Operaciones', value: sumVuelos, hint: 'Vuelos realizados por el Top 10', icon: 'bi-bar-chart-fill', tone: 'emerald' },
      { label: 'Horas de Flota', value: `${sumHoras} h`, hint: 'Horas acumuladas en periodo', icon: 'bi-clock-fill', tone: 'amber' },
      { label: 'Aeronave Más Activa', value: topAvion, hint: rows[0] ? rows[0].modelo : 'Sin datos', icon: 'bi-award-fill', tone: 'navy' },
    ];
  } else if (tipo === 'top_rutas') {
    const [result] = await pool.query(
      `SELECT o.codigo_iata AS origen_iata,
              o.nombre_ciudad AS origen_ciudad,
              d.codigo_iata AS destino_iata,
              d.nombre_ciudad AS destino_ciudad,
              COUNT(v.id_vuelo) AS total_vuelos,
              SUM(CASE WHEN v.estado = 'COMPLETADO' THEN 1 ELSE 0 END) AS vuelos_completados,
              COALESCE(SUM(GREATEST(1, ROUND(TIMESTAMPDIFF(MINUTE, CONCAT(v.fecha_salida, ' ', v.hora_salida), CONCAT(v.fecha_llegada, ' ', v.hora_llegada)) / 60))), 0) AS horas_totales
         FROM vuelos v
         JOIN bases o     ON o.id_base     = v.id_origen
         JOIN bases d     ON d.id_base     = v.id_destino
         JOIN pilotos pl  ON pl.id_persona = v.id_piloto
         JOIN personas pp ON pp.id_persona = pl.id_persona
         ${whereSql}
        GROUP BY o.id_base, o.codigo_iata, o.nombre_ciudad, d.id_base, d.codigo_iata, d.nombre_ciudad
        ORDER BY total_vuelos DESC, horas_totales DESC
        LIMIT 10`,
      params
    );
    rows = result;
    const sumVuelos = rows.reduce((acc, r) => acc + Number(r.total_vuelos || 0), 0);
    const topRuta = rows[0] ? `${rows[0].origen_iata} → ${rows[0].destino_iata}` : 'N/A';

    summary = [
      { label: 'Rutas Identificadas', value: rows.length, hint: 'Top 10 por frecuencia', icon: 'bi-signpost-split-fill', tone: '' },
      { label: 'Total de Vuelos', value: sumVuelos, hint: 'Frecuencia acumulada', icon: 'bi-airplane-fill', tone: 'emerald' },
      { label: 'Ruta Más Frecuente', value: topRuta, hint: rows[0] ? `${rows[0].total_vuelos} vuelos` : 'Sin datos', icon: 'bi-geo-alt-fill', tone: 'amber' },
      { label: 'Periodo Evaluado', value: PERIOD_LABELS[periodo], hint: startDate && endDate ? `${startDate} a ${endDate}` : 'Histórico completo', icon: 'bi-calendar-range-fill', tone: 'navy' },
    ];
  }

  return res.json({
    ok: true,
    meta: {
      tipo,
      titulo: REPORT_TITLES[tipo],
      periodo,
      periodo_label: PERIOD_LABELS[periodo],
      fecha_inicio: startDate || 'Inicio',
      fecha_fin: endDate || 'Actualidad',
      estado: estado || 'Todos',
      generado_en: new Date().toLocaleString('es-CO'),
    },
    summary,
    rows,
  });
};
