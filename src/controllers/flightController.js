const pool = require('../config/database');
const { validateVuelo, validateAsignacion, VALID_VUELO_STATES } = require('../utils/validators');

function calculateFlightHours(fechaSalida, horaSalida, fechaLlegada, horaLlegada) {
  const dep = new Date(`${fechaSalida}T${horaSalida}`);
  const arr = new Date(`${fechaLlegada}T${horaLlegada}`);
  const diffMs = arr.getTime() - dep.getTime();
  if (!Number.isFinite(diffMs) || diffMs <= 0) return 1;
  return Math.max(1, Math.round(diffMs / 3600000));
}

async function getVuelosList() {
  const [vuelos] = await pool.query(
    `SELECT v.id_vuelo,
            v.codigo_vuelo,
            v.id_origen,
            v.id_destino,
            DATE_FORMAT(v.fecha_salida, '%Y-%m-%d')  AS fecha_salida,
            TIME_FORMAT(v.hora_salida, '%H:%i')      AS hora_salida,
            DATE_FORMAT(v.fecha_llegada, '%Y-%m-%d') AS fecha_llegada,
            TIME_FORMAT(v.hora_llegada, '%H:%i')     AS hora_llegada,
            v.id_avion,
            v.id_piloto,
            v.estado,
            o.codigo_iata AS origen_iata,
            o.nombre_ciudad AS origen_ciudad,
            d.codigo_iata AS destino_iata,
            d.nombre_ciudad AS destino_ciudad,
            a.matricula,
            a.modelo,
            a.estado AS estado_avion,
            p.nombres AS piloto_nombres,
            p.apellidos AS piloto_apellidos,
            pl.licencia_numero
       FROM vuelos v
       JOIN bases o    ON o.id_base    = v.id_origen
       JOIN bases d    ON d.id_base    = v.id_destino
       JOIN aviones a  ON a.id_avion   = v.id_avion
       JOIN pilotos pl ON pl.id_persona = v.id_piloto
       JOIN personas p ON p.id_persona = pl.id_persona
      ORDER BY v.fecha_salida DESC, v.hora_salida DESC, v.id_vuelo DESC`
  );

  const [asignaciones] = await pool.query(
    `SELECT at.id_vuelo,
            at.id_tripulante,
            at.rol_en_vuelo,
            p.nombres,
            p.apellidos,
            tr.rango,
            tr.certificado_medico
       FROM asignacion_tripulacion at
       JOIN tripulantes tr ON tr.id_persona = at.id_tripulante
       JOIN personas p     ON p.id_persona  = tr.id_persona
      ORDER BY at.id_vuelo DESC, p.nombres ASC`
  );

  const byVuelo = new Map();
  asignaciones.forEach((asg) => {
    if (!byVuelo.has(asg.id_vuelo)) byVuelo.set(asg.id_vuelo, []);
    byVuelo.get(asg.id_vuelo).push(asg);
  });

  return vuelos.map((v) => ({
    ...v,
    tripulacion: byVuelo.get(v.id_vuelo) || [],
  }));
}

async function getSingleVuelo(idVuelo) {
  const vuelos = await getVuelosList();
  return vuelos.find((v) => Number(v.id_vuelo) === Number(idVuelo)) || null;
}

/* ==========================================================================
   GET /api/vuelos
   Lista vuelos con bases, aeronave, piloto y tripulación asignada.
   ========================================================================== */
exports.listVuelos = async (req, res) => {
  const vuelos = await getVuelosList();
  return res.json({ ok: true, vuelos, data: vuelos });
};

/* ==========================================================================
   POST /api/vuelos
   Crea un nuevo vuelo validando origen != destino, aeronave operativa y piloto.
   ========================================================================== */
exports.createVuelo = async (req, res) => {
  const { errors, data } = validateVuelo(req.body);
  if (errors.length) {
    return res.status(400).json({ ok: false, title: 'Datos inválidos', errors, message: errors[0] });
  }

  const [[origen]] = await pool.query('SELECT id_base FROM bases WHERE id_base = ? LIMIT 1', [
    data.id_origen,
  ]);
  const [[destino]] = await pool.query('SELECT id_base FROM bases WHERE id_base = ? LIMIT 1', [
    data.id_destino,
  ]);
  if (!origen || !destino) {
    return res.status(400).json({
      ok: false,
      title: 'Bases inválidas',
      errors: ['La base de origen o destino seleccionada no existe.'],
      message: 'La base de origen o destino seleccionada no existe.',
    });
  }

  const [[avion]] = await pool.query('SELECT id_avion, matricula, estado FROM aviones WHERE id_avion = ? LIMIT 1', [
    data.id_avion,
  ]);
  if (!avion) {
    return res.status(400).json({
      ok: false,
      title: 'Aeronave inválida',
      errors: ['La aeronave seleccionada no existe.'],
      message: 'La aeronave seleccionada no existe.',
    });
  }
  if (avion.estado !== 'OPERATIVO') {
    return res.status(400).json({
      ok: false,
      title: 'Aeronave no operativa',
      errors: [`La aeronave ${avion.matricula} se encuentra ${avion.estado.replace(/_/g, ' ')} y no puede programarse.`],
      message: `La aeronave ${avion.matricula} no está en estado OPERATIVO.`,
    });
  }

  const [[piloto]] = await pool.query('SELECT id_persona FROM pilotos WHERE id_persona = ? LIMIT 1', [
    data.id_piloto,
  ]);
  if (!piloto) {
    return res.status(400).json({
      ok: false,
      title: 'Piloto inválido',
      errors: ['El piloto seleccionado no está registrado en la tabla de pilotos.'],
      message: 'El piloto seleccionado no está registrado en la tabla de pilotos.',
    });
  }

  const [result] = await pool.query(
    `INSERT INTO vuelos
       (codigo_vuelo, id_origen, id_destino, fecha_salida, hora_salida, fecha_llegada, hora_llegada, id_avion, id_piloto, estado)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.codigo_vuelo,
      data.id_origen,
      data.id_destino,
      data.fecha_salida,
      data.hora_salida,
      data.fecha_llegada,
      data.hora_llegada,
      data.id_avion,
      data.id_piloto,
      data.estado,
    ]
  );

  const vuelo = await getSingleVuelo(result.insertId);
  return res.status(201).json({
    ok: true,
    title: 'Vuelo programado',
    message: `El vuelo ${data.codigo_vuelo} fue registrado correctamente.`,
    vuelo,
    data: vuelo,
  });
};

/* ==========================================================================
   PUT /api/vuelos/:id
   Actualiza programación y/o estado de un vuelo.
   ========================================================================== */
exports.updateVuelo = async (req, res) => {
  const idVuelo = Number(req.params.id);
  if (!Number.isInteger(idVuelo) || idVuelo <= 0) {
    return res.status(400).json({
      ok: false,
      title: 'Identificador inválido',
      errors: ['El identificador del vuelo no es válido.'],
      message: 'El identificador del vuelo no es válido.',
    });
  }

  const { errors, data } = validateVuelo(req.body);
  if (errors.length) {
    return res.status(400).json({ ok: false, title: 'Datos inválidos', errors, message: errors[0] });
  }

  const [[existing]] = await pool.query(
    'SELECT id_vuelo, id_avion, id_piloto, estado FROM vuelos WHERE id_vuelo = ? LIMIT 1',
    [idVuelo]
  );
  if (!existing) {
    return res.status(404).json({
      ok: false,
      title: 'Vuelo no encontrado',
      errors: ['El vuelo solicitado no existe.'],
      message: 'El vuelo solicitado no existe.',
    });
  }

  const [[origen]] = await pool.query('SELECT id_base FROM bases WHERE id_base = ? LIMIT 1', [
    data.id_origen,
  ]);
  const [[destino]] = await pool.query('SELECT id_base FROM bases WHERE id_base = ? LIMIT 1', [
    data.id_destino,
  ]);
  if (!origen || !destino) {
    return res.status(400).json({
      ok: false,
      title: 'Bases inválidas',
      errors: ['La base de origen o destino seleccionada no existe.'],
      message: 'La base de origen o destino seleccionada no existe.',
    });
  }

  const [[avion]] = await pool.query('SELECT id_avion, matricula, estado FROM aviones WHERE id_avion = ? LIMIT 1', [
    data.id_avion,
  ]);
  if (!avion) {
    return res.status(400).json({
      ok: false,
      title: 'Aeronave inválida',
      errors: ['La aeronave seleccionada no existe.'],
      message: 'La aeronave seleccionada no existe.',
    });
  }
  if (
    avion.estado !== 'OPERATIVO' &&
    (Number(existing.id_avion) !== Number(data.id_avion) ||
      data.estado === 'PROGRAMADO' ||
      data.estado === 'EN_VUELO')
  ) {
    return res.status(400).json({
      ok: false,
      title: 'Aeronave no operativa',
      errors: [`La aeronave ${avion.matricula} no se encuentra OPERATIVA.`],
      message: `La aeronave ${avion.matricula} no se encuentra OPERATIVA.`,
    });
  }

  const [[piloto]] = await pool.query('SELECT id_persona FROM pilotos WHERE id_persona = ? LIMIT 1', [
    data.id_piloto,
  ]);
  if (!piloto) {
    return res.status(400).json({
      ok: false,
      title: 'Piloto inválido',
      errors: ['El piloto seleccionado no existe en la tabla de pilotos.'],
      message: 'El piloto seleccionado no existe en la tabla de pilotos.',
    });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    await conn.query(
      `UPDATE vuelos
          SET codigo_vuelo = ?, id_origen = ?, id_destino = ?,
              fecha_salida = ?, hora_salida = ?, fecha_llegada = ?, hora_llegada = ?,
              id_avion = ?, id_piloto = ?, estado = ?
        WHERE id_vuelo = ?`,
      [
        data.codigo_vuelo,
        data.id_origen,
        data.id_destino,
        data.fecha_salida,
        data.hora_salida,
        data.fecha_llegada,
        data.hora_llegada,
        data.id_avion,
        data.id_piloto,
        data.estado,
        idVuelo,
      ]
    );

    // Si el vuelo pasa por primera vez a COMPLETADO, acreditar horas al piloto
    if (existing.estado !== 'COMPLETADO' && data.estado === 'COMPLETADO') {
      const horas = calculateFlightHours(
        data.fecha_salida,
        data.hora_salida,
        data.fecha_llegada,
        data.hora_llegada
      );
      await conn.query('UPDATE pilotos SET horas_vuelo = horas_vuelo + ? WHERE id_persona = ?', [
        horas,
        data.id_piloto,
      ]);
    }

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  const vuelo = await getSingleVuelo(idVuelo);
  return res.json({
    ok: true,
    title: 'Vuelo actualizado',
    message: `La programación del vuelo ${data.codigo_vuelo} fue actualizada correctamente.`,
    vuelo,
    data: vuelo,
  });
};

/* ==========================================================================
   POST /api/vuelos/:id/estado
   Cambia el estado de un vuelo (PROGRAMADO, EN_VUELO, COMPLETADO, CANCELADO).
   ========================================================================== */
exports.changeVueloStatus = async (req, res) => {
  const idVuelo = Number(req.params.id);
  const nuevoEstado = typeof req.body?.estado === 'string' ? req.body.estado.trim().toUpperCase() : '';

  if (!Number.isInteger(idVuelo) || idVuelo <= 0) {
    return res.status(400).json({ ok: false, title: 'ID inválido', message: 'Identificador de vuelo inválido.' });
  }
  if (!VALID_VUELO_STATES.includes(nuevoEstado)) {
    return res.status(400).json({
      ok: false,
      title: 'Estado inválido',
      message: 'El estado debe ser PROGRAMADO, EN_VUELO, COMPLETADO o CANCELADO.',
    });
  }

  const [[v]] = await pool.query(
    `SELECT id_vuelo, codigo_vuelo, id_piloto, estado,
            DATE_FORMAT(fecha_salida, '%Y-%m-%d') AS fecha_salida,
            TIME_FORMAT(hora_salida, '%H:%i:%s') AS hora_salida,
            DATE_FORMAT(fecha_llegada, '%Y-%m-%d') AS fecha_llegada,
            TIME_FORMAT(hora_llegada, '%H:%i:%s') AS hora_llegada
       FROM vuelos WHERE id_vuelo = ? LIMIT 1`,
    [idVuelo]
  );
  if (!v) {
    return res.status(404).json({ ok: false, title: 'No encontrado', message: 'El vuelo no existe.' });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query('UPDATE vuelos SET estado = ? WHERE id_vuelo = ?', [nuevoEstado, idVuelo]);

    if (v.estado !== 'COMPLETADO' && nuevoEstado === 'COMPLETADO') {
      const horas = calculateFlightHours(v.fecha_salida, v.hora_salida, v.fecha_llegada, v.hora_llegada);
      await conn.query('UPDATE pilotos SET horas_vuelo = horas_vuelo + ? WHERE id_persona = ?', [
        horas,
        v.id_piloto,
      ]);
    }
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  const vuelo = await getSingleVuelo(idVuelo);
  return res.json({
    ok: true,
    title: `Vuelo ${nuevoEstado.replace(/_/g, ' ')}`,
    message: `El vuelo ${v.codigo_vuelo} cambió a estado ${nuevoEstado.replace(/_/g, ' ')}.`,
    vuelo,
    data: vuelo,
  });
};

/* ==========================================================================
   ASIGNACIÓN DE TRIPULACIÓN (asignacion_tripulacion)
   ========================================================================== */

async function getAsignacionesList(idVuelo = null) {
  const params = [];
  let where = '';
  if (idVuelo) {
    where = 'WHERE at.id_vuelo = ?';
    params.push(idVuelo);
  }
  const [rows] = await pool.query(
    `SELECT at.id_vuelo,
            at.id_tripulante,
            at.rol_en_vuelo,
            v.codigo_vuelo,
            DATE_FORMAT(v.fecha_salida, '%Y-%m-%d') AS fecha_salida,
            TIME_FORMAT(v.hora_salida, '%H:%i')     AS hora_salida,
            v.estado AS estado_vuelo,
            o.codigo_iata AS origen_iata,
            d.codigo_iata AS destino_iata,
            p.cedula_identidad,
            p.nombres,
            p.apellidos,
            tr.rango,
            tr.certificado_medico
       FROM asignacion_tripulacion at
       JOIN vuelos v       ON v.id_vuelo     = at.id_vuelo
       JOIN bases o        ON o.id_base      = v.id_origen
       JOIN bases d        ON d.id_base      = v.id_destino
       JOIN tripulantes tr ON tr.id_persona  = at.id_tripulante
       JOIN personas p     ON p.id_persona   = tr.id_persona
       ${where}
      ORDER BY v.fecha_salida DESC, at.id_vuelo DESC, p.nombres ASC`,
    params
  );
  return rows;
}

exports.listAsignaciones = async (req, res) => {
  const idVuelo = req.query.id_vuelo ? Number(req.query.id_vuelo) : null;
  const asignaciones = await getAsignacionesList(idVuelo);
  return res.json({ ok: true, asignaciones, data: asignaciones });
};

exports.createAsignacion = async (req, res) => {
  const { errors, data } = validateAsignacion(req.body);
  if (errors.length) {
    return res.status(400).json({ ok: false, title: 'Datos inválidos', errors, message: errors[0] });
  }

  const [[vuelo]] = await pool.query('SELECT id_vuelo, codigo_vuelo FROM vuelos WHERE id_vuelo = ? LIMIT 1', [
    data.id_vuelo,
  ]);
  if (!vuelo) {
    return res.status(404).json({ ok: false, title: 'Vuelo no encontrado', errors: ['El vuelo no existe.'], message: 'El vuelo no existe.' });
  }

  const [[trip]] = await pool.query(
    `SELECT tr.id_persona, p.nombres, p.apellidos
       FROM tripulantes tr
       JOIN personas p ON p.id_persona = tr.id_persona
      WHERE tr.id_persona = ? LIMIT 1`,
    [data.id_tripulante]
  );
  if (!trip) {
    return res.status(404).json({
      ok: false,
      title: 'Tripulante no encontrado',
      errors: ['La persona seleccionada no está registrada como tripulante.'],
      message: 'La persona seleccionada no está registrada como tripulante.',
    });
  }

  await pool.query(
    `INSERT INTO asignacion_tripulacion (id_vuelo, id_tripulante, rol_en_vuelo)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE rol_en_vuelo = VALUES(rol_en_vuelo)`,
    [data.id_vuelo, data.id_tripulante, data.rol_en_vuelo]
  );

  const asignaciones = await getAsignacionesList();
  return res.status(201).json({
    ok: true,
    title: 'Tripulación asignada',
    message: `${trip.nombres} ${trip.apellidos} fue asignado(a) al vuelo ${vuelo.codigo_vuelo} como ${data.rol_en_vuelo}.`,
    asignaciones,
  });
};

exports.updateAsignacion = async (req, res) => {
  const idVuelo = Number(req.params.id_vuelo);
  const idTripulante = Number(req.params.id_tripulante);

  if (!Number.isInteger(idVuelo) || idVuelo <= 0 || !Number.isInteger(idTripulante) || idTripulante <= 0) {
    return res.status(400).json({
      ok: false,
      title: 'Identificadores inválidos',
      errors: ['Los identificadores de vuelo o tripulante no son válidos.'],
      message: 'Los identificadores de vuelo o tripulante no son válidos.',
    });
  }

  const { errors, data } = validateAsignacion({
    id_vuelo: idVuelo,
    id_tripulante: idTripulante,
    rol_en_vuelo: req.body.rol_en_vuelo,
    nuevo_id_tripulante: req.body.nuevo_id_tripulante,
  });
  if (errors.length) {
    return res.status(400).json({ ok: false, title: 'Datos inválidos', errors, message: errors[0] });
  }

  const [[existing]] = await pool.query(
    'SELECT id_vuelo, id_tripulante FROM asignacion_tripulacion WHERE id_vuelo = ? AND id_tripulante = ? LIMIT 1',
    [idVuelo, idTripulante]
  );
  if (!existing) {
    return res.status(404).json({
      ok: false,
      title: 'Asignación no encontrada',
      errors: ['No existe esa asignación de tripulación para el vuelo indicado.'],
      message: 'No existe esa asignación de tripulación para el vuelo indicado.',
    });
  }

  const targetTripulante = data.nuevo_id_tripulante || idTripulante;
  if (targetTripulante !== idTripulante) {
    const [[trip]] = await pool.query('SELECT id_persona FROM tripulantes WHERE id_persona = ? LIMIT 1', [
      targetTripulante,
    ]);
    if (!trip) {
      return res.status(404).json({
        ok: false,
        title: 'Tripulante inválido',
        errors: ['El nuevo tripulante seleccionado no existe.'],
        message: 'El nuevo tripulante seleccionado no existe.',
      });
    }
    const [[dup]] = await pool.query(
      'SELECT 1 AS existe FROM asignacion_tripulacion WHERE id_vuelo = ? AND id_tripulante = ? LIMIT 1',
      [idVuelo, targetTripulante]
    );
    if (dup) {
      return res.status(409).json({
        ok: false,
        title: 'Tripulante ya asignado',
        errors: ['El tripulante seleccionado ya se encuentra asignado a este mismo vuelo.'],
        message: 'El tripulante seleccionado ya se encuentra asignado a este mismo vuelo.',
      });
    }
  }

  await pool.query(
    `UPDATE asignacion_tripulacion
        SET id_tripulante = ?, rol_en_vuelo = ?
      WHERE id_vuelo = ? AND id_tripulante = ?`,
    [targetTripulante, data.rol_en_vuelo, idVuelo, idTripulante]
  );

  const asignaciones = await getAsignacionesList();
  return res.json({
    ok: true,
    title: 'Asignación actualizada',
    message: `La asignación de tripulación se actualizó correctamente (${data.rol_en_vuelo}).`,
    asignaciones,
  });
};

exports.calculateFlightHours = calculateFlightHours;
