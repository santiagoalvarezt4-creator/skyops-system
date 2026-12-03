const crypto = require('crypto');
const pool = require('../config/database');
const { fetchDashboardData } = require('./userController');
const { calculateFlightHours } = require('./flightController');

function buildVerificationCode(vuelo) {
  const seed = `${vuelo.id_vuelo}|${vuelo.codigo_vuelo}|${vuelo.fecha_salida_iso}|${vuelo.matricula}`;
  const hash = crypto.createHash('sha256').update(seed).digest('hex').slice(0, 6).toUpperCase();
  const year = String(vuelo.fecha_salida_iso || new Date().toISOString()).slice(0, 4);
  return `AG-CONST-${year}-${String(vuelo.id_vuelo).padStart(4, '0')}-${hash}`;
}

exports.adminDashboard = async (req, res) => {
  const data = await fetchDashboardData();
  res.render('admin/dashboard', {
    title: 'Gestión de Personal y Flota',
    activePage: 'dashboard',
    ...data,
  });
};

exports.pilotoPortal = async (req, res) => {
  const { idPersona, rol } = req.session.user;

  const [[perfil]] = await pool.query(
    `SELECT p.id_persona, p.cedula_identidad, p.nombres, p.apellidos, p.telefono, p.direccion,
            b.codigo_iata, b.nombre_ciudad, b.nombre_aeropuerto,
            pl.licencia_numero, pl.horas_vuelo,
            tr.rango, tr.certificado_medico
       FROM personas p
       JOIN bases b            ON b.id_base     = p.id_base_regreso
       LEFT JOIN pilotos pl    ON pl.id_persona = p.id_persona
       LEFT JOIN tripulantes tr ON tr.id_persona = p.id_persona
      WHERE p.id_persona = ?
      LIMIT 1`,
    [idPersona]
  );

  let vuelosRows = [];
  if (rol === 'TRIPULANTE') {
    const [rows] = await pool.query(
      `SELECT v.id_vuelo, v.codigo_vuelo, v.estado,
              o.codigo_iata AS origen,  o.nombre_ciudad AS ciudad_origen,  o.nombre_aeropuerto AS aeropuerto_origen,
              d.codigo_iata AS destino, d.nombre_ciudad AS ciudad_destino, d.nombre_aeropuerto AS aeropuerto_destino,
              DATE_FORMAT(v.fecha_salida, '%Y-%m-%d')  AS fecha_salida_iso,
              DATE_FORMAT(v.fecha_salida, '%d/%m/%Y')  AS fecha_salida,
              TIME_FORMAT(v.hora_salida, '%H:%i')      AS hora_salida,
              TIME_FORMAT(v.hora_salida, '%H:%i:%s')   AS hora_salida_full,
              DATE_FORMAT(v.fecha_llegada, '%Y-%m-%d') AS fecha_llegada_iso,
              DATE_FORMAT(v.fecha_llegada, '%d/%m/%Y') AS fecha_llegada,
              TIME_FORMAT(v.hora_llegada, '%H:%i')     AS hora_llegada,
              TIME_FORMAT(v.hora_llegada, '%H:%i:%s')  AS hora_llegada_full,
              a.matricula, a.modelo, a.capacidad_asientos,
              pp.nombres AS piloto_nombres, pp.apellidos AS piloto_apellidos, pl.licencia_numero AS piloto_licencia,
              at.rol_en_vuelo
         FROM asignacion_tripulacion at
         JOIN vuelos v     ON v.id_vuelo    = at.id_vuelo
         JOIN bases o      ON o.id_base     = v.id_origen
         JOIN bases d      ON d.id_base     = v.id_destino
         JOIN aviones a    ON a.id_avion    = v.id_avion
         JOIN pilotos pl   ON pl.id_persona = v.id_piloto
         JOIN personas pp  ON pp.id_persona = pl.id_persona
        WHERE at.id_tripulante = ?
        ORDER BY v.fecha_salida DESC, v.hora_salida DESC`,
      [idPersona]
    );
    vuelosRows = rows;
  } else {
    const [rows] = await pool.query(
      `SELECT v.id_vuelo, v.codigo_vuelo, v.estado,
              o.codigo_iata AS origen,  o.nombre_ciudad AS ciudad_origen,  o.nombre_aeropuerto AS aeropuerto_origen,
              d.codigo_iata AS destino, d.nombre_ciudad AS ciudad_destino, d.nombre_aeropuerto AS aeropuerto_destino,
              DATE_FORMAT(v.fecha_salida, '%Y-%m-%d')  AS fecha_salida_iso,
              DATE_FORMAT(v.fecha_salida, '%d/%m/%Y')  AS fecha_salida,
              TIME_FORMAT(v.hora_salida, '%H:%i')      AS hora_salida,
              TIME_FORMAT(v.hora_salida, '%H:%i:%s')   AS hora_salida_full,
              DATE_FORMAT(v.fecha_llegada, '%Y-%m-%d') AS fecha_llegada_iso,
              DATE_FORMAT(v.fecha_llegada, '%d/%m/%Y') AS fecha_llegada,
              TIME_FORMAT(v.hora_llegada, '%H:%i')     AS hora_llegada,
              TIME_FORMAT(v.hora_llegada, '%H:%i:%s')  AS hora_llegada_full,
              a.matricula, a.modelo, a.capacidad_asientos,
              pp.nombres AS piloto_nombres, pp.apellidos AS piloto_apellidos, pl.licencia_numero AS piloto_licencia,
              'Piloto al Mando' AS rol_en_vuelo
         FROM vuelos v
         JOIN bases o      ON o.id_base     = v.id_origen
         JOIN bases d      ON d.id_base     = v.id_destino
         JOIN aviones a    ON a.id_avion    = v.id_avion
         JOIN pilotos pl   ON pl.id_persona = v.id_piloto
         JOIN personas pp  ON pp.id_persona = pl.id_persona
        WHERE v.id_piloto = ?
        ORDER BY v.fecha_salida DESC, v.hora_salida DESC`,
      [idPersona]
    );
    vuelosRows = rows;
  }

  // Cargar tripulación asignada para los vuelos del usuario (para constancia oficial)
  const crewByFlight = new Map();
  if (vuelosRows.length) {
    const ids = vuelosRows.map((v) => v.id_vuelo);
    const [crewRows] = await pool.query(
      `SELECT at.id_vuelo, at.rol_en_vuelo, p.nombres, p.apellidos, tr.rango, tr.certificado_medico
         FROM asignacion_tripulacion at
         JOIN tripulantes tr ON tr.id_persona = at.id_tripulante
         JOIN personas p     ON p.id_persona  = tr.id_persona
        WHERE at.id_vuelo IN (?)
        ORDER BY p.nombres ASC`,
      [ids]
    );
    crewRows.forEach((c) => {
      if (!crewByFlight.has(c.id_vuelo)) crewByFlight.set(c.id_vuelo, []);
      crewByFlight.get(c.id_vuelo).push(c);
    });
  }

  const vuelos = vuelosRows.map((v) => {
    const duracion_horas = calculateFlightHours(
      v.fecha_salida_iso,
      v.hora_salida_full,
      v.fecha_llegada_iso,
      v.hora_llegada_full
    );
    return {
      ...v,
      duracion_horas,
      codigo_verificacion: buildVerificationCode(v),
      tripulacion: crewByFlight.get(v.id_vuelo) || [],
    };
  });

  res.render('piloto/portal', {
    title: rol === 'TRIPULANTE' ? 'Portal del Tripulante' : 'Portal del Piloto',
    perfil,
    vuelos,
    esPiloto: rol === 'PILOTO',
    esTripulante: rol === 'TRIPULANTE',
  });
};

/* ==========================================================================
   POST /piloto/vuelos/:id/iniciar
   El piloto marca su vuelo PROGRAMADO como EN_VUELO.
   ========================================================================== */
exports.iniciarVuelo = async (req, res) => {
  const { idPersona } = req.session.user;
  const idVuelo = Number(req.params.id);

  if (!Number.isInteger(idVuelo) || idVuelo <= 0) {
    return res.status(400).json({ ok: false, title: 'ID inválido', message: 'Identificador de vuelo inválido.' });
  }

  const [[vuelo]] = await pool.query(
    'SELECT id_vuelo, codigo_vuelo, id_piloto, estado FROM vuelos WHERE id_vuelo = ? LIMIT 1',
    [idVuelo]
  );

  if (!vuelo) {
    return res.status(404).json({ ok: false, title: 'No encontrado', message: 'El vuelo no existe.' });
  }
  if (Number(vuelo.id_piloto) !== Number(idPersona)) {
    return res.status(403).json({
      ok: false,
      title: 'Sin autorización',
      message: 'Solo el piloto asignado a este vuelo puede iniciar la operación.',
    });
  }
  if (vuelo.estado !== 'PROGRAMADO') {
    return res.status(400).json({
      ok: false,
      title: 'Acción no disponible',
      message: `Solo se pueden iniciar vuelos en estado PROGRAMADO (estado actual: ${vuelo.estado}).`,
    });
  }

  await pool.query("UPDATE vuelos SET estado = 'EN_VUELO' WHERE id_vuelo = ?", [idVuelo]);

  return res.json({
    ok: true,
    id_vuelo: idVuelo,
    estado: 'EN_VUELO',
    title: 'Vuelo iniciado',
    message: `El vuelo ${vuelo.codigo_vuelo} ahora se encuentra EN VUELO.`,
  });
};

/* ==========================================================================
   POST /piloto/vuelos/:id/finalizar
   El piloto finaliza el vuelo (PROGRAMADO o EN_VUELO -> COMPLETADO) y suma
   automáticamente las horas de vuelo (mínimo 1 hora) a pilotos.horas_vuelo
   dentro de una transacción MySQL.
   ========================================================================== */
exports.finalizarVuelo = async (req, res) => {
  const { idPersona } = req.session.user;
  const idVuelo = Number(req.params.id);

  if (!Number.isInteger(idVuelo) || idVuelo <= 0) {
    return res.status(400).json({ ok: false, title: 'ID inválido', message: 'Identificador de vuelo inválido.' });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [[vuelo]] = await conn.query(
      `SELECT id_vuelo, codigo_vuelo, id_piloto, estado,
              DATE_FORMAT(fecha_salida, '%Y-%m-%d')  AS fecha_salida_iso,
              TIME_FORMAT(hora_salida, '%H:%i:%s')   AS hora_salida_full,
              DATE_FORMAT(fecha_llegada, '%Y-%m-%d') AS fecha_llegada_iso,
              TIME_FORMAT(hora_llegada, '%H:%i:%s')  AS hora_llegada_full
         FROM vuelos
        WHERE id_vuelo = ?
        FOR UPDATE`,
      [idVuelo]
    );

    if (!vuelo) {
      await conn.rollback();
      return res.status(404).json({ ok: false, title: 'No encontrado', message: 'El vuelo no existe.' });
    }
    if (Number(vuelo.id_piloto) !== Number(idPersona)) {
      await conn.rollback();
      return res.status(403).json({
        ok: false,
        title: 'Sin autorización',
        message: 'Solo el piloto asignado puede finalizar y reportar este vuelo.',
      });
    }
    if (!['PROGRAMADO', 'EN_VUELO'].includes(vuelo.estado)) {
      await conn.rollback();
      return res.status(400).json({
        ok: false,
        title: 'Vuelo no finalizable',
        message: `El vuelo ya se encuentra en estado ${vuelo.estado}.`,
      });
    }

    const horasAcreditadas = calculateFlightHours(
      vuelo.fecha_salida_iso,
      vuelo.hora_salida_full,
      vuelo.fecha_llegada_iso,
      vuelo.hora_llegada_full
    );

    await conn.query("UPDATE vuelos SET estado = 'COMPLETADO' WHERE id_vuelo = ?", [idVuelo]);
    await conn.query('UPDATE pilotos SET horas_vuelo = horas_vuelo + ? WHERE id_persona = ?', [
      horasAcreditadas,
      idPersona,
    ]);

    const [[pilotoActualizado]] = await conn.query(
      'SELECT horas_vuelo FROM pilotos WHERE id_persona = ? LIMIT 1',
      [idPersona]
    );

    await conn.commit();

    return res.json({
      ok: true,
      id_vuelo: idVuelo,
      estado: 'COMPLETADO',
      horas_acreditadas: horasAcreditadas,
      horas_vuelo_total: pilotoActualizado ? Number(pilotoActualizado.horas_vuelo) : horasAcreditadas,
      title: 'Vuelo reportado y completado',
      message: `El vuelo ${vuelo.codigo_vuelo} fue marcado como COMPLETADO. Se acreditaron ${horasAcreditadas} hora(s) a tu registro.`,
    });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};
