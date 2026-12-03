const pool = require('../config/database');
const { validateBase } = require('../utils/validators');

async function getBasesWithCounts() {
  const [bases] = await pool.query(
    `SELECT b.id_base,
            b.codigo_iata,
            b.nombre_ciudad,
            b.nombre_aeropuerto,
            COUNT(DISTINCT a.id_avion) AS total_aviones,
            COUNT(DISTINCT a.id_avion) AS aeronaves_asociadas,
            (SELECT COUNT(*) FROM personas p WHERE p.id_base_regreso = b.id_base) AS total_personas
       FROM bases b
       LEFT JOIN aviones a ON a.id_base_asignada = b.id_base
      GROUP BY b.id_base, b.codigo_iata, b.nombre_ciudad, b.nombre_aeropuerto
      ORDER BY b.codigo_iata ASC`
  );
  return bases;
}

async function getSingleBase(idBase) {
  const [[base]] = await pool.query(
    `SELECT b.id_base,
            b.codigo_iata,
            b.nombre_ciudad,
            b.nombre_aeropuerto,
            COUNT(DISTINCT a.id_avion) AS total_aviones,
            COUNT(DISTINCT a.id_avion) AS aeronaves_asociadas,
            (SELECT COUNT(*) FROM personas p WHERE p.id_base_regreso = b.id_base) AS total_personas
       FROM bases b
       LEFT JOIN aviones a ON a.id_base_asignada = b.id_base
      WHERE b.id_base = ?
      GROUP BY b.id_base, b.codigo_iata, b.nombre_ciudad, b.nombre_aeropuerto
      LIMIT 1`,
    [idBase]
  );
  return base || null;
}

/* ==========================================================================
   GET /api/bases
   Retorna listado de bases con cantidad de aeronaves asociadas.
   ========================================================================== */
exports.listBases = async (req, res) => {
  const bases = await getBasesWithCounts();
  return res.json({
    ok: true,
    bases,
    data: bases,
  });
};

/* ==========================================================================
   POST /api/bases
   Valida y crea una nueva base (codigo_iata, nombre_ciudad, nombre_aeropuerto).
   ========================================================================== */
exports.createBase = async (req, res) => {
  const { errors, data } = validateBase(req.body);
  if (errors.length) {
    return res.status(400).json({
      ok: false,
      title: 'Datos inválidos',
      errors,
      message: errors[0],
    });
  }

  const [[dup]] = await pool.query(
    'SELECT 1 AS existe FROM bases WHERE codigo_iata = ? LIMIT 1',
    [data.codigo_iata]
  );
  if (dup) {
    return res.status(409).json({
      ok: false,
      title: 'Código IATA duplicado',
      errors: [`Ya existe una base registrada con el código IATA ${data.codigo_iata}.`],
      message: `Ya existe una base registrada con el código IATA ${data.codigo_iata}.`,
    });
  }

  try {
    const [result] = await pool.query(
      `INSERT INTO bases (codigo_iata, nombre_ciudad, nombre_aeropuerto)
       VALUES (?, ?, ?)`,
      [data.codigo_iata, data.nombre_ciudad, data.nombre_aeropuerto]
    );

    const base = await getSingleBase(result.insertId);
    return res.status(201).json({
      ok: true,
      title: 'Base registrada',
      message: `La base ${data.codigo_iata} (${data.nombre_ciudad}) fue creada correctamente.`,
      base,
      data: base,
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        ok: false,
        title: 'Base duplicada',
        errors: ['El código IATA ingresado ya se encuentra registrado.'],
        message: 'El código IATA ingresado ya se encuentra registrado.',
      });
    }
    throw err;
  }
};

/* ==========================================================================
   PUT /api/bases/:id
   Actualiza datos de la base.
   ========================================================================== */
exports.updateBase = async (req, res) => {
  const idBase = Number(req.params.id);
  if (!Number.isInteger(idBase) || idBase <= 0) {
    return res.status(400).json({
      ok: false,
      title: 'Identificador inválido',
      errors: ['El identificador de la base no es válido.'],
      message: 'El identificador de la base no es válido.',
    });
  }

  const { errors, data } = validateBase(req.body);
  if (errors.length) {
    return res.status(400).json({
      ok: false,
      title: 'Datos inválidos',
      errors,
      message: errors[0],
    });
  }

  const [[existing]] = await pool.query('SELECT id_base FROM bases WHERE id_base = ? LIMIT 1', [idBase]);
  if (!existing) {
    return res.status(404).json({
      ok: false,
      title: 'Base no encontrada',
      errors: ['La base solicitada no existe.'],
      message: 'La base solicitada no existe.',
    });
  }

  const [[dup]] = await pool.query(
    'SELECT 1 AS existe FROM bases WHERE codigo_iata = ? AND id_base <> ? LIMIT 1',
    [data.codigo_iata, idBase]
  );
  if (dup) {
    return res.status(409).json({
      ok: false,
      title: 'Código IATA en uso',
      errors: [`Otra base ya utiliza el código IATA ${data.codigo_iata}.`],
      message: `Otra base ya utiliza el código IATA ${data.codigo_iata}.`,
    });
  }

  await pool.query(
    `UPDATE bases
        SET codigo_iata = ?, nombre_ciudad = ?, nombre_aeropuerto = ?
      WHERE id_base = ?`,
    [data.codigo_iata, data.nombre_ciudad, data.nombre_aeropuerto, idBase]
  );

  const base = await getSingleBase(idBase);
  return res.json({
    ok: true,
    title: 'Base actualizada',
    message: `Los datos de la base ${data.codigo_iata} fueron actualizados correctamente.`,
    base,
    data: base,
  });
};

