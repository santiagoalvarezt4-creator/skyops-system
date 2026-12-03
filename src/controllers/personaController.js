const pool = require('../config/database');
const { validatePersona } = require('../utils/validators');

async function getPersonasList() {
  const [personas] = await pool.query(
    `SELECT p.id_persona,
            p.cedula_identidad,
            p.nombres,
            p.apellidos,
            p.telefono,
            p.direccion,
            p.id_base_regreso,
            b.codigo_iata,
            b.nombre_ciudad,
            u.id_usuario,
            u.email,
            u.estado AS estado_usuario,
            r.nombre AS rol,
            (pl.id_persona IS NOT NULL) AS es_piloto,
            (tr.id_persona IS NOT NULL) AS es_tripulante
       FROM personas p
       JOIN bases b          ON b.id_base     = p.id_base_regreso
       LEFT JOIN usuarios u  ON u.id_persona  = p.id_persona
       LEFT JOIN roles r     ON r.id_rol      = u.id_rol
       LEFT JOIN pilotos pl  ON pl.id_persona = p.id_persona
       LEFT JOIN tripulantes tr ON tr.id_persona = p.id_persona
      ORDER BY p.id_persona DESC`
  );
  return personas;
}

async function getSinglePersona(idPersona) {
  const [[persona]] = await pool.query(
    `SELECT p.id_persona,
            p.cedula_identidad,
            p.nombres,
            p.apellidos,
            p.telefono,
            p.direccion,
            p.id_base_regreso,
            b.codigo_iata,
            b.nombre_ciudad,
            u.id_usuario,
            u.email,
            u.estado AS estado_usuario,
            r.nombre AS rol,
            (pl.id_persona IS NOT NULL) AS es_piloto,
            (tr.id_persona IS NOT NULL) AS es_tripulante
       FROM personas p
       JOIN bases b          ON b.id_base     = p.id_base_regreso
       LEFT JOIN usuarios u  ON u.id_persona  = p.id_persona
       LEFT JOIN roles r     ON r.id_rol      = u.id_rol
       LEFT JOIN pilotos pl  ON pl.id_persona = p.id_persona
       LEFT JOIN tripulantes tr ON tr.id_persona = p.id_persona
      WHERE p.id_persona = ?
      LIMIT 1`,
    [idPersona]
  );
  return persona || null;
}

/* ==========================================================================
   GET /api/personas
   Lista todos los registros de la tabla personas.
   ========================================================================== */
exports.listPersonas = async (req, res) => {
  const personas = await getPersonasList();
  return res.json({ ok: true, personas, data: personas });
};

/* ==========================================================================
   POST /api/personas
   Crea un registro independiente en la tabla personas.
   ========================================================================== */
exports.createPersona = async (req, res) => {
  const { errors, data } = validatePersona(req.body);
  if (errors.length) {
    return res.status(400).json({ ok: false, title: 'Datos inválidos', errors, message: errors[0] });
  }

  const [[base]] = await pool.query('SELECT id_base FROM bases WHERE id_base = ? LIMIT 1', [
    data.id_base_regreso,
  ]);
  if (!base) {
    return res.status(400).json({
      ok: false,
      title: 'Base inválida',
      errors: ['La base de regreso seleccionada no existe.'],
      message: 'La base de regreso seleccionada no existe.',
    });
  }

  const [[dup]] = await pool.query(
    'SELECT 1 AS existe FROM personas WHERE cedula_identidad = ? LIMIT 1',
    [data.cedula_identidad]
  );
  if (dup) {
    return res.status(409).json({
      ok: false,
      title: 'Cédula duplicada',
      errors: [`Ya existe una persona registrada con la cédula ${data.cedula_identidad}.`],
      message: `Ya existe una persona registrada con la cédula ${data.cedula_identidad}.`,
    });
  }

  const [result] = await pool.query(
    `INSERT INTO personas (cedula_identidad, nombres, apellidos, telefono, direccion, id_base_regreso)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      data.cedula_identidad,
      data.nombres,
      data.apellidos,
      data.telefono,
      data.direccion,
      data.id_base_regreso,
    ]
  );

  const persona = await getSinglePersona(result.insertId);
  return res.status(201).json({
    ok: true,
    title: 'Persona registrada',
    message: `${data.nombres} ${data.apellidos} fue registrada correctamente.`,
    persona,
    data: persona,
  });
};

/* ==========================================================================
   PUT /api/personas/:id
   Actualiza un registro existente en personas.
   ========================================================================== */
exports.updatePersona = async (req, res) => {
  const idPersona = Number(req.params.id);
  if (!Number.isInteger(idPersona) || idPersona <= 0) {
    return res.status(400).json({
      ok: false,
      title: 'Identificador inválido',
      errors: ['El identificador de persona no es válido.'],
      message: 'El identificador de persona no es válido.',
    });
  }

  const { errors, data } = validatePersona(req.body);
  if (errors.length) {
    return res.status(400).json({ ok: false, title: 'Datos inválidos', errors, message: errors[0] });
  }

  const [[existing]] = await pool.query(
    'SELECT id_persona FROM personas WHERE id_persona = ? LIMIT 1',
    [idPersona]
  );
  if (!existing) {
    return res.status(404).json({
      ok: false,
      title: 'Persona no encontrada',
      errors: ['El registro de persona solicitado no existe.'],
      message: 'El registro de persona solicitado no existe.',
    });
  }

  const [[base]] = await pool.query('SELECT id_base FROM bases WHERE id_base = ? LIMIT 1', [
    data.id_base_regreso,
  ]);
  if (!base) {
    return res.status(400).json({
      ok: false,
      title: 'Base inválida',
      errors: ['La base de regreso seleccionada no existe.'],
      message: 'La base de regreso seleccionada no existe.',
    });
  }

  const [[dup]] = await pool.query(
    'SELECT 1 AS existe FROM personas WHERE cedula_identidad = ? AND id_persona <> ? LIMIT 1',
    [data.cedula_identidad, idPersona]
  );
  if (dup) {
    return res.status(409).json({
      ok: false,
      title: 'Cédula en uso',
      errors: [`Otra persona ya tiene registrada la cédula ${data.cedula_identidad}.`],
      message: `Otra persona ya tiene registrada la cédula ${data.cedula_identidad}.`,
    });
  }

  await pool.query(
    `UPDATE personas
        SET cedula_identidad = ?, nombres = ?, apellidos = ?, telefono = ?, direccion = ?, id_base_regreso = ?
      WHERE id_persona = ?`,
    [
      data.cedula_identidad,
      data.nombres,
      data.apellidos,
      data.telefono,
      data.direccion,
      data.id_base_regreso,
      idPersona,
    ]
  );

  const persona = await getSinglePersona(idPersona);
  return res.json({
    ok: true,
    title: 'Persona actualizada',
    message: `Los datos de ${data.nombres} ${data.apellidos} fueron actualizados.`,
    persona,
    data: persona,
  });
};
