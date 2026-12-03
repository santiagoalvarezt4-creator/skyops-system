const pool = require('../config/database');
const { validateAvion } = require('../utils/validators');

async function getFleetList() {
  const [aviones] = await pool.query(
    `SELECT a.id_avion,
            a.matricula,
            a.modelo,
            a.capacidad_asientos,
            a.id_base_asignada,
            a.estado,
            b.codigo_iata,
            b.nombre_ciudad,
            b.nombre_aeropuerto
       FROM aviones a
       LEFT JOIN bases b ON b.id_base = a.id_base_asignada
      ORDER BY a.id_avion DESC`
  );
  return aviones;
}

async function getSingleAvion(idAvion) {
  const [[avion]] = await pool.query(
    `SELECT a.id_avion,
            a.matricula,
            a.modelo,
            a.capacidad_asientos,
            a.id_base_asignada,
            a.estado,
            b.codigo_iata,
            b.nombre_ciudad,
            b.nombre_aeropuerto
       FROM aviones a
       LEFT JOIN bases b ON b.id_base = a.id_base_asignada
      WHERE a.id_avion = ?
      LIMIT 1`,
    [idAvion]
  );
  return avion || null;
}

async function getFleetStats() {
  const [[stats]] = await pool.query(
    `SELECT
       COUNT(*) AS aviones,
       SUM(CASE WHEN estado = 'OPERATIVO' THEN 1 ELSE 0 END) AS aviones_operativos
     FROM aviones`
  );
  return {
    aviones: Number(stats.aviones || 0),
    aviones_operativos: Number(stats.aviones_operativos || 0),
  };
}

/* ==========================================================================
   GET /api/aviones
   Retorna flota con datos de base asignada (matricula, modelo,
   capacidad_asientos, id_base_asignada, estado).
   ========================================================================== */
exports.listAviones = async (req, res) => {
  const [aviones, stats] = await Promise.all([getFleetList(), getFleetStats()]);
  return res.json({
    ok: true,
    aviones,
    data: aviones,
    stats,
  });
};

/* ==========================================================================
   POST /api/aviones
   Valida y registra nueva aeronave (matrícula en mayúsculas,
   capacidad numérica positiva).
   ========================================================================== */
exports.createAvion = async (req, res) => {
  const { errors, data } = validateAvion(req.body, { isUpdate: false });
  if (errors.length) {
    return res.status(400).json({
      ok: false,
      title: 'Datos inválidos',
      errors,
      message: errors[0],
    });
  }

  const [[base]] = await pool.query('SELECT id_base FROM bases WHERE id_base = ? LIMIT 1', [
    data.id_base_asignada,
  ]);
  if (!base) {
    return res.status(400).json({
      ok: false,
      title: 'Base no válida',
      errors: ['La base operativa seleccionada no existe.'],
      message: 'La base operativa seleccionada no existe.',
    });
  }

  const [[dup]] = await pool.query('SELECT 1 AS existe FROM aviones WHERE matricula = ? LIMIT 1', [
    data.matricula,
  ]);
  if (dup) {
    return res.status(409).json({
      ok: false,
      title: 'Matrícula duplicada',
      errors: [`Ya existe una aeronave registrada con la matrícula ${data.matricula}.`],
      message: `Ya existe una aeronave registrada con la matrícula ${data.matricula}.`,
    });
  }

  try {
    const [result] = await pool.query(
      `INSERT INTO aviones (matricula, modelo, capacidad_asientos, id_base_asignada, estado)
       VALUES (?, ?, ?, ?, ?)`,
      [data.matricula, data.modelo, data.capacidad_asientos, data.id_base_asignada, data.estado]
    );

    const [avion, stats] = await Promise.all([getSingleAvion(result.insertId), getFleetStats()]);
    return res.status(201).json({
      ok: true,
      title: 'Aeronave registrada',
      message: `La aeronave ${data.matricula} (${data.modelo}) fue incorporada a la flota.`,
      avion,
      data: avion,
      stats,
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        ok: false,
        title: 'Matrícula duplicada',
        errors: ['La matrícula ingresada ya pertenece a otra aeronave.'],
        message: 'La matrícula ingresada ya pertenece a otra aeronave.',
      });
    }
    throw err;
  }
};

/* ==========================================================================
   PUT /api/aviones/:id
   Modifica modelo, capacidad o base (y matrícula/estado si se envían).
   ========================================================================== */
exports.updateAvion = async (req, res) => {
  const idAvion = Number(req.params.id);
  if (!Number.isInteger(idAvion) || idAvion <= 0) {
    return res.status(400).json({
      ok: false,
      title: 'Identificador inválido',
      errors: ['El identificador de la aeronave no es válido.'],
      message: 'El identificador de la aeronave no es válido.',
    });
  }

  const { errors, data } = validateAvion(req.body, { isUpdate: true });
  if (errors.length) {
    return res.status(400).json({
      ok: false,
      title: 'Datos inválidos',
      errors,
      message: errors[0],
    });
  }

  const [[existing]] = await pool.query(
    'SELECT id_avion, matricula, estado FROM aviones WHERE id_avion = ? LIMIT 1',
    [idAvion]
  );
  if (!existing) {
    return res.status(404).json({
      ok: false,
      title: 'Aeronave no encontrada',
      errors: ['La aeronave solicitada no existe.'],
      message: 'La aeronave solicitada no existe.',
    });
  }

  const [[base]] = await pool.query('SELECT id_base FROM bases WHERE id_base = ? LIMIT 1', [
    data.id_base_asignada,
  ]);
  if (!base) {
    return res.status(400).json({
      ok: false,
      title: 'Base no válida',
      errors: ['La base operativa seleccionada no existe.'],
      message: 'La base operativa seleccionada no existe.',
    });
  }

  const matriculaFinal = data.matricula || existing.matricula;
  if (matriculaFinal !== existing.matricula) {
    const [[dup]] = await pool.query(
      'SELECT 1 AS existe FROM aviones WHERE matricula = ? AND id_avion <> ? LIMIT 1',
      [matriculaFinal, idAvion]
    );
    if (dup) {
      return res.status(409).json({
        ok: false,
        title: 'Matrícula en uso',
        errors: [`Otra aeronave ya tiene registrada la matrícula ${matriculaFinal}.`],
        message: `Otra aeronave ya tiene registrada la matrícula ${matriculaFinal}.`,
      });
    }
  }

  const estadoFinal = req.body.estado ? data.estado : existing.estado;

  await pool.query(
    `UPDATE aviones
        SET matricula = ?, modelo = ?, capacidad_asientos = ?, id_base_asignada = ?, estado = ?
      WHERE id_avion = ?`,
    [matriculaFinal, data.modelo, data.capacidad_asientos, data.id_base_asignada, estadoFinal, idAvion]
  );

  const [avion, stats] = await Promise.all([getSingleAvion(idAvion), getFleetStats()]);
  return res.json({
    ok: true,
    title: 'Aeronave actualizada',
    message: `Los datos de la aeronave ${matriculaFinal} fueron actualizados correctamente.`,
    avion,
    data: avion,
    stats,
  });
};

/* ==========================================================================
   POST /api/aviones/toggle-status/:id
   Cambia el estado entre 'OPERATIVO', 'EN_MANTENIMIENTO' y 'FUERA_SERVICIO'.
   ========================================================================== */
exports.toggleStatus = async (req, res) => {
  const idAvion = Number(req.params.id);
  if (!Number.isInteger(idAvion) || idAvion <= 0) {
    return res.status(400).json({
      ok: false,
      title: 'Identificador inválido',
      errors: ['El identificador de la aeronave no es válido.'],
      message: 'El identificador de la aeronave no es válido.',
    });
  }

  const [[existing]] = await pool.query(
    'SELECT id_avion, matricula, modelo, estado FROM aviones WHERE id_avion = ? LIMIT 1',
    [idAvion]
  );
  if (!existing) {
    return res.status(404).json({
      ok: false,
      title: 'Aeronave no encontrada',
      errors: ['La aeronave solicitada no existe.'],
      message: 'La aeronave solicitada no existe.',
    });
  }

  const VALID_STATES = ['OPERATIVO', 'EN_MANTENIMIENTO', 'FUERA_SERVICIO'];
  const requested = typeof req.body?.estado === 'string' ? req.body.estado.trim().toUpperCase() : '';
  let nuevoEstado;
  if (requested && VALID_STATES.includes(requested)) {
    nuevoEstado = requested;
  } else {
    const idx = VALID_STATES.indexOf(existing.estado);
    nuevoEstado = VALID_STATES[(idx + 1) % VALID_STATES.length];
  }

  await pool.query('UPDATE aviones SET estado = ? WHERE id_avion = ?', [nuevoEstado, idAvion]);

  const [avion, stats] = await Promise.all([getSingleAvion(idAvion), getFleetStats()]);
  const labelEstado = nuevoEstado.replace(/_/g, ' ');

  return res.json({
    ok: true,
    id_avion: idAvion,
    estado: nuevoEstado,
    avion,
    data: avion,
    stats,
    title: `Estado: ${labelEstado}`,
    message: `La aeronave ${existing.matricula} (${existing.modelo}) pasó a estado ${labelEstado}.`,
  });
};

