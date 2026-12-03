const pool = require('../config/database');
const { validateRole } = require('../utils/validators');

async function getRolesWithCounts() {
  const [roles] = await pool.query(
    `SELECT r.id_rol,
            r.nombre,
            r.descripcion,
            COUNT(u.id_usuario) AS total_usuarios
       FROM roles r
       LEFT JOIN usuarios u ON u.id_rol = r.id_rol
      GROUP BY r.id_rol, r.nombre, r.descripcion
      ORDER BY r.id_rol ASC`
  );
  return roles;
}

async function getSingleRole(idRol) {
  const [[rol]] = await pool.query(
    `SELECT r.id_rol,
            r.nombre,
            r.descripcion,
            COUNT(u.id_usuario) AS total_usuarios
       FROM roles r
       LEFT JOIN usuarios u ON u.id_rol = r.id_rol
      WHERE r.id_rol = ?
      GROUP BY r.id_rol, r.nombre, r.descripcion
      LIMIT 1`,
    [idRol]
  );
  return rol || null;
}

/* ==========================================================================
   GET /api/roles
   Lista roles con conteo de usuarios asignados.
   ========================================================================== */
exports.listRoles = async (req, res) => {
  const roles = await getRolesWithCounts();
  return res.json({ ok: true, roles, data: roles });
};

/* ==========================================================================
   POST /api/roles
   Crea un nuevo rol (nombre, descripcion).
   ========================================================================== */
exports.createRole = async (req, res) => {
  const { errors, data } = validateRole(req.body);
  if (errors.length) {
    return res.status(400).json({ ok: false, title: 'Datos inválidos', errors, message: errors[0] });
  }

  const [[dup]] = await pool.query('SELECT 1 AS existe FROM roles WHERE nombre = ? LIMIT 1', [
    data.nombre,
  ]);
  if (dup) {
    return res.status(409).json({
      ok: false,
      title: 'Rol duplicado',
      errors: [`Ya existe un rol con el nombre ${data.nombre}.`],
      message: `Ya existe un rol con el nombre ${data.nombre}.`,
    });
  }

  const [result] = await pool.query('INSERT INTO roles (nombre, descripcion) VALUES (?, ?)', [
    data.nombre,
    data.descripcion || null,
  ]);

  const rol = await getSingleRole(result.insertId);
  return res.status(201).json({
    ok: true,
    title: 'Rol creado',
    message: `El rol ${data.nombre} fue creado correctamente.`,
    rol,
    data: rol,
  });
};

/* ==========================================================================
   PUT /api/roles/:id
   Actualiza nombre y descripción de un rol.
   ========================================================================== */
exports.updateRole = async (req, res) => {
  const idRol = Number(req.params.id);
  if (!Number.isInteger(idRol) || idRol <= 0) {
    return res.status(400).json({
      ok: false,
      title: 'Identificador inválido',
      errors: ['El identificador del rol no es válido.'],
      message: 'El identificador del rol no es válido.',
    });
  }

  const { errors, data } = validateRole(req.body);
  if (errors.length) {
    return res.status(400).json({ ok: false, title: 'Datos inválidos', errors, message: errors[0] });
  }

  const [[existing]] = await pool.query('SELECT id_rol FROM roles WHERE id_rol = ? LIMIT 1', [idRol]);
  if (!existing) {
    return res.status(404).json({
      ok: false,
      title: 'Rol no encontrado',
      errors: ['El rol solicitado no existe.'],
      message: 'El rol solicitado no existe.',
    });
  }

  const [[dup]] = await pool.query(
    'SELECT 1 AS existe FROM roles WHERE nombre = ? AND id_rol <> ? LIMIT 1',
    [data.nombre, idRol]
  );
  if (dup) {
    return res.status(409).json({
      ok: false,
      title: 'Nombre en uso',
      errors: [`Otro rol ya utiliza el nombre ${data.nombre}.`],
      message: `Otro rol ya utiliza el nombre ${data.nombre}.`,
    });
  }

  await pool.query('UPDATE roles SET nombre = ?, descripcion = ? WHERE id_rol = ?', [
    data.nombre,
    data.descripcion || null,
    idRol,
  ]);

  const rol = await getSingleRole(idRol);
  return res.json({
    ok: true,
    title: 'Rol actualizado',
    message: `El rol ${data.nombre} fue actualizado correctamente.`,
    rol,
    data: rol,
  });
};
