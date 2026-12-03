const bcrypt = require('bcryptjs');
const pool = require('../config/database');
const { validateUserCreate, validateUserUpdate } = require('../utils/validators');

const SALT_ROUNDS = 10;

const wantsJson = (req) =>
  req.xhr ||
  (req.headers.accept && req.headers.accept.includes('application/json')) ||
  req.query.format === 'json';

/**
 * Obtiene métricas operativas, listado completo de usuarios, roles y bases.
 */
async function fetchDashboardData() {
  const [[stats]] = await pool.query(
    `SELECT
       (SELECT COUNT(*) FROM usuarios)                                                          AS usuarios,
       (SELECT COUNT(*) FROM usuarios WHERE estado = 'ACTIVO')                                  AS usuarios_activos,
       (SELECT COUNT(*) FROM personas)                                                          AS personas,
       (SELECT COUNT(*) FROM roles)                                                             AS roles,
       (SELECT COUNT(*) FROM pilotos)                                                           AS pilotos_total,
       (SELECT COUNT(*) FROM tripulantes)                                                       AS tripulantes_total,
       (SELECT COUNT(*) FROM usuarios u JOIN roles r ON r.id_rol = u.id_rol
         WHERE r.nombre = 'PILOTO' AND u.estado = 'ACTIVO')                                     AS pilotos_activos,
       (SELECT COUNT(*) FROM aviones)                                                           AS aviones,
       (SELECT COUNT(*) FROM aviones WHERE estado = 'OPERATIVO')                                AS aviones_operativos,
       (SELECT COUNT(*) FROM vuelos)                                                            AS vuelos,
       (SELECT COUNT(*) FROM vuelos  WHERE estado = 'PROGRAMADO')                               AS vuelos_programados,
       (SELECT COUNT(*) FROM asignacion_tripulacion)                                            AS asignaciones,
       (SELECT COUNT(*) FROM bases)                                                             AS bases`
  );

  const [usuarios] = await pool.query(
    `SELECT u.id_usuario, u.id_persona, u.email, u.estado, u.id_rol,
            r.nombre AS rol,
            p.cedula_identidad, p.nombres, p.apellidos, p.telefono, p.direccion,
            p.id_base_regreso AS id_base,
            b.codigo_iata, b.nombre_ciudad, b.nombre_aeropuerto,
            DATE_FORMAT(u.created_at, '%d/%m/%Y') AS creado
       FROM usuarios u
       JOIN personas p ON p.id_persona = u.id_persona
       JOIN roles r    ON r.id_rol     = u.id_rol
       JOIN bases b    ON b.id_base    = p.id_base_regreso
      ORDER BY u.id_usuario DESC`
  );

  const [roles] = await pool.query('SELECT id_rol, nombre, descripcion FROM roles ORDER BY id_rol ASC');
  const [bases] = await pool.query(
    'SELECT id_base, codigo_iata, nombre_ciudad, nombre_aeropuerto FROM bases ORDER BY codigo_iata ASC'
  );

  return { stats, usuarios, roles, bases };
}

async function fetchSingleUser(idUsuario) {
  const [[usuario]] = await pool.query(
    `SELECT u.id_usuario, u.id_persona, u.email, u.estado, u.id_rol,
            r.nombre AS rol,
            p.cedula_identidad, p.nombres, p.apellidos, p.telefono, p.direccion,
            p.id_base_regreso AS id_base,
            b.codigo_iata, b.nombre_ciudad, b.nombre_aeropuerto,
            DATE_FORMAT(u.created_at, '%d/%m/%Y') AS creado
       FROM usuarios u
       JOIN personas p ON p.id_persona = u.id_persona
       JOIN roles r    ON r.id_rol     = u.id_rol
       JOIN bases b    ON b.id_base    = p.id_base_regreso
      WHERE u.id_usuario = ?
      LIMIT 1`,
    [idUsuario]
  );
  return usuario || null;
}

/* ==========================================================================
   GET /admin/usuarios
   Obtiene usuarios con sus datos personales (personas), roles (roles),
   bases y estados (ACTIVO/INACTIVO).
   ========================================================================== */
exports.listUsers = async (req, res) => {
  const data = await fetchDashboardData();

  if (wantsJson(req)) {
    return res.json({ ok: true, ...data });
  }

  return res.render('admin/dashboard', {
    title: 'Gestión de Personal y Flota',
    ...data,
  });
};

/* ==========================================================================
   POST /admin/usuarios
   Crea un nuevo usuario insertando en personas y en usuarios con contraseña
   cifrada con bcryptjs (salt 10).
   ========================================================================== */
exports.createUser = async (req, res) => {
  const { errors, data } = validateUserCreate(req.body);

  const respondError = (status, errList, title = 'Validación fallida') => {
    if (wantsJson(req)) {
      return res.status(status).json({ ok: false, title, errors: errList, message: errList[0] });
    }
    req.session.flash = { icon: 'error', title, list: errList };
    return res.redirect('/admin/usuarios');
  };

  if (errors.length) return respondError(400, errors, 'Datos inválidos');

  const [[base]] = await pool.query('SELECT id_base FROM bases WHERE id_base = ? LIMIT 1', [data.id_base]);
  if (!base) return respondError(400, ['La base de operaciones seleccionada no existe.']);

  const [[rol]] = await pool.query('SELECT id_rol, nombre FROM roles WHERE id_rol = ? LIMIT 1', [data.id_rol]);
  if (!rol) return respondError(400, ['El rol seleccionado no existe.']);

  const [[dupCedula]] = await pool.query(
    'SELECT 1 AS existe FROM personas WHERE cedula_identidad = ? LIMIT 1',
    [data.cedula]
  );
  const [[dupEmail]] = await pool.query('SELECT 1 AS existe FROM usuarios WHERE email = ? LIMIT 1', [
    data.email,
  ]);

  const dupErrors = [];
  if (dupCedula) dupErrors.push('Ya existe una persona registrada con esa cédula.');
  if (dupEmail) dupErrors.push('El correo electrónico ya se encuentra registrado.');
  if (dupErrors.length) return respondError(409, dupErrors, 'Registro duplicado');

  let newUserId = null;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [personaResult] = await conn.query(
      `INSERT INTO personas (cedula_identidad, nombres, apellidos, telefono, direccion, id_base_regreso)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [data.cedula, data.nombres, data.apellidos, data.telefono, data.direccion, data.id_base]
    );

    const passwordHash = await bcrypt.hash(data.password, SALT_ROUNDS);

    const [usuarioResult] = await conn.query(
      `INSERT INTO usuarios (id_persona, email, password_hash, id_rol, estado)
       VALUES (?, ?, ?, ?, ?)`,
      [personaResult.insertId, data.email, passwordHash, data.id_rol, data.estado]
    );

    newUserId = usuarioResult.insertId;
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    if (err.code === 'ER_DUP_ENTRY') {
      return respondError(409, ['La cédula o el correo electrónico ya están registrados.'], 'Registro duplicado');
    }
    throw err;
  } finally {
    conn.release();
  }

  if (wantsJson(req)) {
    const usuario = await fetchSingleUser(newUserId);
    const { stats } = await fetchDashboardData();
    return res.status(201).json({
      ok: true,
      title: 'Credencial Creada',
      message: `El usuario ${data.nombres} ${data.apellidos} fue registrado correctamente.`,
      usuario,
      stats,
    });
  }

  req.session.flash = {
    icon: 'success',
    title: 'Credencial creada',
    text: `El usuario ${data.nombres} ${data.apellidos} fue registrado exitosamente.`,
    toast: true,
  };
  return res.redirect('/admin/usuarios');
};

/* ==========================================================================
   POST /admin/usuarios/update/:id
   Actualiza datos personales (nombres, apellidos, teléfono, dirección, base)
   y rol/estado.
   ========================================================================== */
exports.updateUser = async (req, res) => {
  const idUsuario = Number(req.params.id);
  const respondError = (status, errList, title = 'Error al actualizar') => {
    if (wantsJson(req)) {
      return res.status(status).json({ ok: false, title, errors: errList, message: errList[0] });
    }
    req.session.flash = { icon: 'error', title, list: errList };
    return res.redirect('/admin/usuarios');
  };

  if (!Number.isInteger(idUsuario) || idUsuario <= 0) {
    return respondError(400, ['Identificador de usuario inválido.']);
  }

  const { errors, data } = validateUserUpdate(req.body);
  if (errors.length) return respondError(400, errors, 'Revisa los datos');

  const [[existing]] = await pool.query(
    'SELECT id_usuario, id_persona, email, estado FROM usuarios WHERE id_usuario = ? LIMIT 1',
    [idUsuario]
  );
  if (!existing) return respondError(404, ['El usuario solicitado no existe.'], 'No encontrado');

  const [[base]] = await pool.query('SELECT id_base FROM bases WHERE id_base = ? LIMIT 1', [data.id_base]);
  if (!base) return respondError(400, ['La base de operaciones seleccionada no existe.']);

  const [[rol]] = await pool.query('SELECT id_rol FROM roles WHERE id_rol = ? LIMIT 1', [data.id_rol]);
  if (!rol) return respondError(400, ['El rol seleccionado no existe.']);

  if (data.cedula) {
    const [[dupCedula]] = await pool.query(
      'SELECT 1 AS existe FROM personas WHERE cedula_identidad = ? AND id_persona <> ? LIMIT 1',
      [data.cedula, existing.id_persona]
    );
    if (dupCedula) return respondError(409, ['Otra persona ya tiene asignada esa cédula.'], 'Cédula duplicada');
  }

  if (data.email && data.email !== existing.email) {
    const [[dupEmail]] = await pool.query(
      'SELECT 1 AS existe FROM usuarios WHERE email = ? AND id_usuario <> ? LIMIT 1',
      [data.email, idUsuario]
    );
    if (dupEmail) return respondError(409, ['El correo electrónico ya pertenece a otro usuario.'], 'Correo duplicado');
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    if (data.cedula) {
      await conn.query(
        `UPDATE personas
            SET cedula_identidad = ?, nombres = ?, apellidos = ?, telefono = ?, direccion = ?, id_base_regreso = ?
          WHERE id_persona = ?`,
        [data.cedula, data.nombres, data.apellidos, data.telefono, data.direccion, data.id_base, existing.id_persona]
      );
    } else {
      await conn.query(
        `UPDATE personas
            SET nombres = ?, apellidos = ?, telefono = ?, direccion = ?, id_base_regreso = ?
          WHERE id_persona = ?`,
        [data.nombres, data.apellidos, data.telefono, data.direccion, data.id_base, existing.id_persona]
      );
    }

    const emailToSave = data.email || existing.email;
    if (data.password) {
      const passwordHash = await bcrypt.hash(data.password, SALT_ROUNDS);
      await conn.query(
        `UPDATE usuarios
            SET email = ?, password_hash = ?, id_rol = ?, estado = ?
          WHERE id_usuario = ?`,
        [emailToSave, passwordHash, data.id_rol, data.estado, idUsuario]
      );
    } else {
      await conn.query(
        `UPDATE usuarios
            SET email = ?, id_rol = ?, estado = ?
          WHERE id_usuario = ?`,
        [emailToSave, data.id_rol, data.estado, idUsuario]
      );
    }

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    if (err.code === 'ER_DUP_ENTRY') {
      return respondError(409, ['La cédula o el correo ya están registrados por otro usuario.']);
    }
    throw err;
  } finally {
    conn.release();
  }

  if (wantsJson(req)) {
    const usuario = await fetchSingleUser(idUsuario);
    const { stats } = await fetchDashboardData();
    return res.json({
      ok: true,
      title: 'Expediente Actualizado',
      message: `Los datos de ${data.nombres} ${data.apellidos} fueron actualizados.`,
      usuario,
      stats,
    });
  }

  req.session.flash = {
    icon: 'success',
    title: 'Usuario actualizado',
    text: `Los datos de ${data.nombres} ${data.apellidos} se guardaron correctamente.`,
    toast: true,
  };
  return res.redirect('/admin/usuarios');
};

/* ==========================================================================
   POST /admin/usuarios/toggle-status/:id
   Alterna lógicamente el estado entre 'ACTIVO' e 'INACTIVO'.
   ========================================================================== */
exports.toggleStatus = async (req, res) => {
  const idUsuario = Number(req.params.id);
  const respondError = (status, message) => {
    if (wantsJson(req)) {
      return res.status(status).json({ ok: false, title: 'Operación no permitida', message, errors: [message] });
    }
    req.session.flash = { icon: 'error', title: 'Operación no permitida', text: message };
    return res.redirect('/admin/usuarios');
  };

  if (!Number.isInteger(idUsuario) || idUsuario <= 0) {
    return respondError(400, 'Identificador de usuario inválido.');
  }

  const [[user]] = await pool.query(
    `SELECT u.id_usuario, u.estado, p.nombres, p.apellidos
       FROM usuarios u
       JOIN personas p ON p.id_persona = u.id_persona
      WHERE u.id_usuario = ?
      LIMIT 1`,
    [idUsuario]
  );

  if (!user) {
    return respondError(404, 'El usuario no existe.');
  }

  const VALID_STATES = ['ACTIVO', 'INACTIVO', 'BLOQUEADO'];
  const requested = typeof req.body?.estado === 'string' ? req.body.estado.trim().toUpperCase() : '';
  const nuevoEstado =
    requested && VALID_STATES.includes(requested)
      ? requested
      : user.estado === 'ACTIVO'
        ? 'INACTIVO'
        : 'ACTIVO';

  if (req.session.user && Number(req.session.user.id) === idUsuario && nuevoEstado !== 'ACTIVO') {
    return respondError(400, 'No puedes desactivar o bloquear tu propia cuenta con sesión activa.');
  }

  await pool.query('UPDATE usuarios SET estado = ? WHERE id_usuario = ?', [nuevoEstado, idUsuario]);

  if (wantsJson(req)) {
    const usuario = await fetchSingleUser(idUsuario);
    const { stats } = await fetchDashboardData();
    return res.json({
      ok: true,
      id_usuario: idUsuario,
      estado: nuevoEstado,
      usuario,
      stats,
      title: `Estado: ${nuevoEstado}`,
      message: `La cuenta de ${user.nombres} ${user.apellidos} ahora está ${nuevoEstado}.`,
    });
  }

  req.session.flash = {
    icon: 'success',
    title: `Estado: ${nuevoEstado}`,
    text: `La cuenta de ${user.nombres} ${user.apellidos} cambió a ${nuevoEstado}.`,
    toast: true,
  };
  return res.redirect('/admin/usuarios');
};

exports.fetchDashboardData = fetchDashboardData;

