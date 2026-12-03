const pool = require('../config/database');
const { validatePiloto, validateTripulante } = require('../utils/validators');

/* ================================ PILOTOS ================================ */

async function getPilotosList() {
  const [pilotos] = await pool.query(
    `SELECT pl.id_persona,
            pl.licencia_numero,
            pl.horas_vuelo,
            p.cedula_identidad,
            p.nombres,
            p.apellidos,
            p.telefono,
            b.codigo_iata,
            b.nombre_ciudad,
            u.email,
            u.estado AS estado_usuario,
            (SELECT COUNT(*) FROM vuelos v WHERE v.id_piloto = pl.id_persona) AS total_vuelos
       FROM pilotos pl
       JOIN personas p     ON p.id_persona = pl.id_persona
       JOIN bases b        ON b.id_base    = p.id_base_regreso
       LEFT JOIN usuarios u ON u.id_persona = p.id_persona
      ORDER BY pl.horas_vuelo DESC, p.nombres ASC`
  );
  return pilotos;
}

async function getSinglePiloto(idPersona) {
  const [[piloto]] = await pool.query(
    `SELECT pl.id_persona,
            pl.licencia_numero,
            pl.horas_vuelo,
            p.cedula_identidad,
            p.nombres,
            p.apellidos,
            p.telefono,
            b.codigo_iata,
            b.nombre_ciudad,
            u.email,
            u.estado AS estado_usuario,
            (SELECT COUNT(*) FROM vuelos v WHERE v.id_piloto = pl.id_persona) AS total_vuelos
       FROM pilotos pl
       JOIN personas p     ON p.id_persona = pl.id_persona
       JOIN bases b        ON b.id_base    = p.id_base_regreso
       LEFT JOIN usuarios u ON u.id_persona = p.id_persona
      WHERE pl.id_persona = ?
      LIMIT 1`,
    [idPersona]
  );
  return piloto || null;
}

exports.listPilotos = async (req, res) => {
  const [pilotos, [personasDisponibles]] = await Promise.all([
    getPilotosList(),
    pool.query(
      `SELECT p.id_persona, p.cedula_identidad, p.nombres, p.apellidos, b.codigo_iata
         FROM personas p
         JOIN bases b ON b.id_base = p.id_base_regreso
         LEFT JOIN pilotos pl ON pl.id_persona = p.id_persona
        WHERE pl.id_persona IS NULL
        ORDER BY p.nombres ASC`
    ),
  ]);
  return res.json({ ok: true, pilotos, data: pilotos, personas_disponibles: personasDisponibles });
};

exports.createPiloto = async (req, res) => {
  const { errors, data } = validatePiloto(req.body, { isUpdate: false });
  if (errors.length) {
    return res.status(400).json({ ok: false, title: 'Datos inválidos', errors, message: errors[0] });
  }

  const [[persona]] = await pool.query('SELECT id_persona, nombres, apellidos FROM personas WHERE id_persona = ? LIMIT 1', [
    data.id_persona,
  ]);
  if (!persona) {
    return res.status(404).json({
      ok: false,
      title: 'Persona no encontrada',
      errors: ['La persona seleccionada no existe.'],
      message: 'La persona seleccionada no existe.',
    });
  }

  const [[existsPiloto]] = await pool.query('SELECT 1 AS existe FROM pilotos WHERE id_persona = ? LIMIT 1', [
    data.id_persona,
  ]);
  if (existsPiloto) {
    return res.status(409).json({
      ok: false,
      title: 'Piloto ya registrado',
      errors: ['Esta persona ya posee un registro operativo en la tabla de pilotos.'],
      message: 'Esta persona ya posee un registro operativo en la tabla de pilotos.',
    });
  }

  const [[dupLic]] = await pool.query('SELECT 1 AS existe FROM pilotos WHERE licencia_numero = ? LIMIT 1', [
    data.licencia_numero,
  ]);
  if (dupLic) {
    return res.status(409).json({
      ok: false,
      title: 'Licencia duplicada',
      errors: [`El número de licencia ${data.licencia_numero} ya pertenece a otro piloto.`],
      message: `El número de licencia ${data.licencia_numero} ya pertenece a otro piloto.`,
    });
  }

  await pool.query(
    'INSERT INTO pilotos (id_persona, licencia_numero, horas_vuelo) VALUES (?, ?, ?)',
    [data.id_persona, data.licencia_numero, data.horas_vuelo]
  );

  const piloto = await getSinglePiloto(data.id_persona);
  return res.status(201).json({
    ok: true,
    title: 'Piloto registrado',
    message: `${persona.nombres} ${persona.apellidos} fue acreditado como piloto (${data.licencia_numero}).`,
    piloto,
    data: piloto,
  });
};

exports.updatePiloto = async (req, res) => {
  const idPersona = Number(req.params.id);
  if (!Number.isInteger(idPersona) || idPersona <= 0) {
    return res.status(400).json({
      ok: false,
      title: 'Identificador inválido',
      errors: ['El identificador del piloto no es válido.'],
      message: 'El identificador del piloto no es válido.',
    });
  }

  const { errors, data } = validatePiloto(req.body, { isUpdate: true });
  if (errors.length) {
    return res.status(400).json({ ok: false, title: 'Datos inválidos', errors, message: errors[0] });
  }

  const [[existing]] = await pool.query('SELECT id_persona FROM pilotos WHERE id_persona = ? LIMIT 1', [
    idPersona,
  ]);
  if (!existing) {
    return res.status(404).json({
      ok: false,
      title: 'Piloto no encontrado',
      errors: ['El piloto solicitado no existe.'],
      message: 'El piloto solicitado no existe.',
    });
  }

  const [[dupLic]] = await pool.query(
    'SELECT 1 AS existe FROM pilotos WHERE licencia_numero = ? AND id_persona <> ? LIMIT 1',
    [data.licencia_numero, idPersona]
  );
  if (dupLic) {
    return res.status(409).json({
      ok: false,
      title: 'Licencia duplicada',
      errors: [`Otro piloto ya tiene asignada la licencia ${data.licencia_numero}.`],
      message: `Otro piloto ya tiene asignada la licencia ${data.licencia_numero}.`,
    });
  }

  await pool.query(
    'UPDATE pilotos SET licencia_numero = ?, horas_vuelo = ? WHERE id_persona = ?',
    [data.licencia_numero, data.horas_vuelo, idPersona]
  );

  const piloto = await getSinglePiloto(idPersona);
  return res.json({
    ok: true,
    title: 'Piloto actualizado',
    message: `La información del piloto (${data.licencia_numero}) fue actualizada.`,
    piloto,
    data: piloto,
  });
};

/* ============================== TRIPULANTES ============================== */

async function getTripulantesList() {
  const [tripulantes] = await pool.query(
    `SELECT tr.id_persona,
            tr.rango,
            tr.certificado_medico,
            p.cedula_identidad,
            p.nombres,
            p.apellidos,
            p.telefono,
            b.codigo_iata,
            b.nombre_ciudad,
            u.email,
            u.estado AS estado_usuario,
            (SELECT COUNT(*) FROM asignacion_tripulacion at2 WHERE at2.id_tripulante = tr.id_persona) AS total_asignaciones
       FROM tripulantes tr
       JOIN personas p     ON p.id_persona = tr.id_persona
       JOIN bases b        ON b.id_base    = p.id_base_regreso
       LEFT JOIN usuarios u ON u.id_persona = p.id_persona
      ORDER BY p.nombres ASC`
  );
  return tripulantes;
}

async function getSingleTripulante(idPersona) {
  const [[tripulante]] = await pool.query(
    `SELECT tr.id_persona,
            tr.rango,
            tr.certificado_medico,
            p.cedula_identidad,
            p.nombres,
            p.apellidos,
            p.telefono,
            b.codigo_iata,
            b.nombre_ciudad,
            u.email,
            u.estado AS estado_usuario,
            (SELECT COUNT(*) FROM asignacion_tripulacion at2 WHERE at2.id_tripulante = tr.id_persona) AS total_asignaciones
       FROM tripulantes tr
       JOIN personas p     ON p.id_persona = tr.id_persona
       JOIN bases b        ON b.id_base    = p.id_base_regreso
       LEFT JOIN usuarios u ON u.id_persona = p.id_persona
      WHERE tr.id_persona = ?
      LIMIT 1`,
    [idPersona]
  );
  return tripulante || null;
}

exports.listTripulantes = async (req, res) => {
  const [tripulantes, [personasDisponibles]] = await Promise.all([
    getTripulantesList(),
    pool.query(
      `SELECT p.id_persona, p.cedula_identidad, p.nombres, p.apellidos, b.codigo_iata
         FROM personas p
         JOIN bases b ON b.id_base = p.id_base_regreso
         LEFT JOIN tripulantes tr ON tr.id_persona = p.id_persona
        WHERE tr.id_persona IS NULL
        ORDER BY p.nombres ASC`
    ),
  ]);
  return res.json({
    ok: true,
    tripulantes,
    data: tripulantes,
    personas_disponibles: personasDisponibles,
  });
};

exports.createTripulante = async (req, res) => {
  const { errors, data } = validateTripulante(req.body, { isUpdate: false });
  if (errors.length) {
    return res.status(400).json({ ok: false, title: 'Datos inválidos', errors, message: errors[0] });
  }

  const [[persona]] = await pool.query('SELECT id_persona, nombres, apellidos FROM personas WHERE id_persona = ? LIMIT 1', [
    data.id_persona,
  ]);
  if (!persona) {
    return res.status(404).json({
      ok: false,
      title: 'Persona no encontrada',
      errors: ['La persona seleccionada no existe.'],
      message: 'La persona seleccionada no existe.',
    });
  }

  const [[exists]] = await pool.query('SELECT 1 AS existe FROM tripulantes WHERE id_persona = ? LIMIT 1', [
    data.id_persona,
  ]);
  if (exists) {
    return res.status(409).json({
      ok: false,
      title: 'Tripulante ya registrado',
      errors: ['Esta persona ya posee un registro en la tabla de tripulantes.'],
      message: 'Esta persona ya posee un registro en la tabla de tripulantes.',
    });
  }

  await pool.query(
    'INSERT INTO tripulantes (id_persona, rango, certificado_medico) VALUES (?, ?, ?)',
    [data.id_persona, data.rango, data.certificado_medico]
  );

  const tripulante = await getSingleTripulante(data.id_persona);
  return res.status(201).json({
    ok: true,
    title: 'Tripulante registrado',
    message: `${persona.nombres} ${persona.apellidos} fue asignado como ${data.rango}.`,
    tripulante,
    data: tripulante,
  });
};

exports.updateTripulante = async (req, res) => {
  const idPersona = Number(req.params.id);
  if (!Number.isInteger(idPersona) || idPersona <= 0) {
    return res.status(400).json({
      ok: false,
      title: 'Identificador inválido',
      errors: ['El identificador del tripulante no es válido.'],
      message: 'El identificador del tripulante no es válido.',
    });
  }

  const { errors, data } = validateTripulante(req.body, { isUpdate: true });
  if (errors.length) {
    return res.status(400).json({ ok: false, title: 'Datos inválidos', errors, message: errors[0] });
  }

  const [[existing]] = await pool.query('SELECT id_persona FROM tripulantes WHERE id_persona = ? LIMIT 1', [
    idPersona,
  ]);
  if (!existing) {
    return res.status(404).json({
      ok: false,
      title: 'Tripulante no encontrado',
      errors: ['El tripulante solicitado no existe.'],
      message: 'El tripulante solicitado no existe.',
    });
  }

  await pool.query(
    'UPDATE tripulantes SET rango = ?, certificado_medico = ? WHERE id_persona = ?',
    [data.rango, data.certificado_medico, idPersona]
  );

  const tripulante = await getSingleTripulante(idPersona);
  return res.json({
    ok: true,
    title: 'Tripulante actualizado',
    message: `El perfil de tripulación (${data.rango}) fue actualizado correctamente.`,
    tripulante,
    data: tripulante,
  });
};
