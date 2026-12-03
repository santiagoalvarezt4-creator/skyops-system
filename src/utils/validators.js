/**
 * Validaciones del lado del servidor para todas las entidades de AeroGestión.
 */
const PATTERNS = {
  email: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/,
  digits: /^\d+$/,
  letters: /^[A-Za-zÁÉÍÓÚáéíóúÑñÜü]+(?:\s[A-Za-zÁÉÍÓÚáéíóúÑñÜü]+)*$/,
  // Mínimo 8 caracteres, al menos una letra y un número (bcrypt admite hasta 72 bytes)
  password: /^(?=.*[A-Za-z])(?=.*\d).{8,72}$/,
  date: /^\d{4}-\d{2}-\d{2}$/,
  time: /^\d{2}:\d{2}(:\d{2})?$/,
};

const VALID_USER_STATES = ['ACTIVO', 'INACTIVO', 'BLOQUEADO'];
const VALID_AVION_STATES = ['OPERATIVO', 'EN_MANTENIMIENTO', 'FUERA_SERVICIO'];
const VALID_VUELO_STATES = ['PROGRAMADO', 'EN_VUELO', 'COMPLETADO', 'CANCELADO'];

const clean = (v) =>
  typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : v != null ? String(v).trim() : '';

const isEmpty = (v) => clean(v) === '';

function validateEmail(email, errors) {
  if (isEmpty(email)) errors.push('El correo electrónico es obligatorio.');
  else if (!PATTERNS.email.test(clean(email)) || clean(email).length > 150)
    errors.push('El formato del correo electrónico no es válido.');
}

function validatePassword(password, confirm, errors, requireConfirm = true) {
  if (!password) return errors.push('La contraseña es obligatoria.');
  if (!PATTERNS.password.test(password))
    errors.push('La contraseña debe tener mínimo 8 caracteres e incluir letras y números.');
  if (requireConfirm && password !== confirm) errors.push('Las contraseñas no coinciden.');
}

function validateLogin({ email, password }) {
  const errors = [];
  if (isEmpty(email) || !password) {
    errors.push('Completa el correo y la contraseña.');
    return { errors, data: { email: clean(email).toLowerCase() } };
  }
  validateEmail(email, errors);
  return { errors, data: { email: clean(email).toLowerCase(), password } };
}

function validateRegister(body) {
  const errors = [];
  const data = {
    cedula: clean(body.cedula),
    nombres: clean(body.nombres),
    apellidos: clean(body.apellidos),
    telefono: clean(body.telefono),
    direccion: clean(body.direccion),
    id_base: clean(body.id_base),
    email: clean(body.email).toLowerCase(),
  };

  const required = {
    cedula: 'cédula',
    nombres: 'nombres',
    apellidos: 'apellidos',
    telefono: 'teléfono',
    direccion: 'dirección',
    id_base: 'base de operaciones',
    email: 'correo electrónico',
  };
  const missing = Object.keys(required).filter((k) => data[k] === '');
  if (missing.length || !body.password) {
    errors.push(
      `Campos obligatorios vacíos: ${[...missing.map((k) => required[k]), ...(!body.password ? ['contraseña'] : [])].join(', ')}.`
    );
    return { errors, data };
  }

  if (!PATTERNS.digits.test(data.cedula) || data.cedula.length < 5 || data.cedula.length > 20)
    errors.push('La cédula debe contener solo números (entre 5 y 20 dígitos).');
  if (!PATTERNS.letters.test(data.nombres) || data.nombres.length > 100)
    errors.push('Los nombres solo pueden contener letras y espacios.');
  if (!PATTERNS.letters.test(data.apellidos) || data.apellidos.length > 100)
    errors.push('Los apellidos solo pueden contener letras y espacios.');
  if (!PATTERNS.digits.test(data.telefono) || data.telefono.length < 7 || data.telefono.length > 20)
    errors.push('El teléfono debe contener solo números (entre 7 y 20 dígitos).');
  if (data.direccion.length < 5 || data.direccion.length > 200)
    errors.push('La dirección debe tener entre 5 y 200 caracteres.');
  if (!PATTERNS.digits.test(data.id_base)) errors.push('Selecciona una base de operaciones válida.');

  validateEmail(data.email, errors);
  validatePassword(body.password, body.confirm_password, errors, true);

  return { errors, data: { ...data, password: body.password } };
}

/**
 * Validación estricta para creación de usuario desde consola Admin (POST /admin/usuarios).
 */
function validateUserCreate(body = {}) {
  const errors = [];
  const rawEstado = clean(body.estado || 'ACTIVO').toUpperCase();
  const data = {
    cedula: clean(body.cedula || body.cedula_identidad),
    nombres: clean(body.nombres),
    apellidos: clean(body.apellidos),
    telefono: clean(body.telefono),
    direccion: clean(body.direccion),
    id_base: clean(body.id_base || body.id_base_regreso || body.base),
    id_rol: clean(body.id_rol || body.rol),
    email: clean(body.email).toLowerCase(),
    estado: VALID_USER_STATES.includes(rawEstado) ? rawEstado : 'ACTIVO',
  };

  const required = {
    cedula: 'cédula',
    nombres: 'nombres',
    apellidos: 'apellidos',
    telefono: 'teléfono',
    direccion: 'dirección',
    id_base: 'base operativa',
    id_rol: 'rol',
    email: 'correo electrónico',
  };

  const missing = Object.keys(required).filter((k) => data[k] === '');
  if (missing.length || !body.password) {
    errors.push(
      `Campos obligatorios vacíos: ${[...missing.map((k) => required[k]), ...(!body.password ? ['contraseña'] : [])].join(', ')}.`
    );
    return { errors, data };
  }

  if (!PATTERNS.digits.test(data.cedula) || data.cedula.length < 5 || data.cedula.length > 20)
    errors.push('La cédula debe contener solo números (entre 5 y 20 dígitos).');
  if (!PATTERNS.letters.test(data.nombres) || data.nombres.length > 100)
    errors.push('Los nombres solo pueden contener letras y espacios.');
  if (!PATTERNS.letters.test(data.apellidos) || data.apellidos.length > 100)
    errors.push('Los apellidos solo pueden contener letras y espacios.');
  if (!PATTERNS.digits.test(data.telefono) || data.telefono.length < 7 || data.telefono.length > 20)
    errors.push('El teléfono debe contener solo números (entre 7 y 20 dígitos).');
  if (data.direccion.length < 5 || data.direccion.length > 200)
    errors.push('La dirección debe tener entre 5 y 200 caracteres.');
  if (!PATTERNS.digits.test(data.id_base))
    errors.push('Selecciona una base operativa válida.');
  if (!PATTERNS.digits.test(data.id_rol))
    errors.push('Selecciona un rol válido.');
  if (!VALID_USER_STATES.includes(rawEstado))
    errors.push('El estado del usuario debe ser ACTIVO, INACTIVO o BLOQUEADO.');

  validateEmail(data.email, errors);
  const checkConfirm = typeof body.confirm_password === 'string' && body.confirm_password.length > 0;
  validatePassword(body.password, body.confirm_password, errors, checkConfirm);

  return { errors, data: { ...data, password: body.password } };
}

/**
 * Validación estricta para actualización de usuario desde consola Admin (POST /admin/usuarios/update/:id).
 */
function validateUserUpdate(body = {}) {
  const errors = [];
  const rawEstado = clean(body.estado || 'ACTIVO').toUpperCase();
  const data = {
    cedula: clean(body.cedula || body.cedula_identidad),
    nombres: clean(body.nombres),
    apellidos: clean(body.apellidos),
    telefono: clean(body.telefono),
    direccion: clean(body.direccion),
    id_base: clean(body.id_base || body.id_base_regreso || body.base),
    id_rol: clean(body.id_rol || body.rol),
    email: clean(body.email).toLowerCase(),
    estado: VALID_USER_STATES.includes(rawEstado) ? rawEstado : 'ACTIVO',
    password: body.password ? String(body.password) : '',
  };

  const required = {
    nombres: 'nombres',
    apellidos: 'apellidos',
    telefono: 'teléfono',
    direccion: 'dirección',
    id_base: 'base operativa',
    id_rol: 'rol',
  };

  const missing = Object.keys(required).filter((k) => data[k] === '');
  if (missing.length) {
    errors.push(`Campos obligatorios vacíos: ${missing.map((k) => required[k]).join(', ')}.`);
    return { errors, data };
  }

  if (data.cedula && (!PATTERNS.digits.test(data.cedula) || data.cedula.length < 5 || data.cedula.length > 20))
    errors.push('La cédula debe contener solo números (entre 5 y 20 dígitos).');
  if (!PATTERNS.letters.test(data.nombres) || data.nombres.length > 100)
    errors.push('Los nombres solo pueden contener letras y espacios.');
  if (!PATTERNS.letters.test(data.apellidos) || data.apellidos.length > 100)
    errors.push('Los apellidos solo pueden contener letras y espacios.');
  if (!PATTERNS.digits.test(data.telefono) || data.telefono.length < 7 || data.telefono.length > 20)
    errors.push('El teléfono debe contener solo números (entre 7 y 20 dígitos).');
  if (data.direccion.length < 5 || data.direccion.length > 200)
    errors.push('La dirección debe tener entre 5 y 200 caracteres.');
  if (!PATTERNS.digits.test(data.id_base))
    errors.push('Selecciona una base operativa válida.');
  if (!PATTERNS.digits.test(data.id_rol))
    errors.push('Selecciona un rol válido.');
  if (!VALID_USER_STATES.includes(rawEstado))
    errors.push('El estado del usuario debe ser ACTIVO, INACTIVO o BLOQUEADO.');

  if (data.email) validateEmail(data.email, errors);
  if (data.password) {
    const checkConfirm = typeof body.confirm_password === 'string' && body.confirm_password.length > 0;
    validatePassword(data.password, body.confirm_password, errors, checkConfirm);
  }

  return { errors, data };
}

/**
 * Validación para gestión independiente de `personas` (/api/personas).
 */
function validatePersona(body = {}) {
  const errors = [];
  const data = {
    cedula_identidad: clean(body.cedula_identidad || body.cedula),
    nombres: clean(body.nombres),
    apellidos: clean(body.apellidos),
    telefono: clean(body.telefono),
    direccion: clean(body.direccion),
    id_base_regreso: clean(body.id_base_regreso || body.id_base),
  };

  const required = {
    cedula_identidad: 'cédula de identidad',
    nombres: 'nombres',
    apellidos: 'apellidos',
    telefono: 'teléfono',
    direccion: 'dirección',
    id_base_regreso: 'base de regreso',
  };

  const missing = Object.keys(required).filter((k) => data[k] === '');
  if (missing.length) {
    errors.push(`Campos obligatorios vacíos: ${missing.map((k) => required[k]).join(', ')}.`);
    return { errors, data };
  }

  if (!PATTERNS.digits.test(data.cedula_identidad) || data.cedula_identidad.length < 5 || data.cedula_identidad.length > 20)
    errors.push('La cédula debe contener solo números (entre 5 y 20 dígitos).');
  if (!PATTERNS.letters.test(data.nombres) || data.nombres.length > 100)
    errors.push('Los nombres solo pueden contener letras y espacios.');
  if (!PATTERNS.letters.test(data.apellidos) || data.apellidos.length > 100)
    errors.push('Los apellidos solo pueden contener letras y espacios.');
  if (!PATTERNS.digits.test(data.telefono) || data.telefono.length < 7 || data.telefono.length > 20)
    errors.push('El teléfono debe contener solo números (entre 7 y 20 dígitos).');
  if (data.direccion.length < 5 || data.direccion.length > 200)
    errors.push('La dirección debe tener entre 5 y 200 caracteres.');
  if (!PATTERNS.digits.test(data.id_base_regreso) || Number(data.id_base_regreso) <= 0)
    errors.push('Selecciona una base de regreso válida.');
  else data.id_base_regreso = Number(data.id_base_regreso);

  return { errors, data };
}

/**
 * Validación para `roles` (/api/roles).
 */
function validateRole(body = {}) {
  const errors = [];
  const data = {
    nombre: clean(body.nombre).toUpperCase().replace(/\s+/g, '_'),
    descripcion: clean(body.descripcion),
  };

  if (!data.nombre) {
    errors.push('El nombre del rol es obligatorio.');
    return { errors, data };
  }

  if (!/^[A-Z0-9_]{3,50}$/.test(data.nombre)) {
    errors.push('El nombre del rol debe tener entre 3 y 50 caracteres (letras mayúsculas, números o guion bajo).');
  }
  if (data.descripcion.length > 255) {
    errors.push('La descripción del rol no puede superar los 255 caracteres.');
  }

  return { errors, data };
}

function validateForgot({ email }) {
  const errors = [];
  validateEmail(email, errors);
  return { errors, data: { email: clean(email).toLowerCase() } };
}

function validateReset({ password, confirm_password }) {
  const errors = [];
  validatePassword(password, confirm_password, errors, true);
  return { errors, data: { password } };
}

/**
 * Validación para creación y actualización de Bases Operativas (/api/bases).
 */
function validateBase(body = {}) {
  const errors = [];
  const data = {
    codigo_iata: clean(body.codigo_iata).toUpperCase(),
    nombre_ciudad: clean(body.nombre_ciudad),
    nombre_aeropuerto: clean(body.nombre_aeropuerto),
  };

  const required = {
    codigo_iata: 'código IATA',
    nombre_ciudad: 'ciudad',
    nombre_aeropuerto: 'nombre del aeropuerto',
  };

  const missing = Object.keys(required).filter((k) => data[k] === '');
  if (missing.length) {
    errors.push(`Campos obligatorios vacíos: ${missing.map((k) => required[k]).join(', ')}.`);
    return { errors, data };
  }

  if (!/^[A-Z]{3}$/.test(data.codigo_iata)) {
    errors.push('El código IATA debe contener exactamente 3 letras (ej. BOG, MDE).');
  }
  if (!PATTERNS.letters.test(data.nombre_ciudad) || data.nombre_ciudad.length < 2 || data.nombre_ciudad.length > 100) {
    errors.push('La ciudad solo puede contener letras y espacios (entre 2 y 100 caracteres).');
  }
  if (data.nombre_aeropuerto.length < 3 || data.nombre_aeropuerto.length > 150) {
    errors.push('El nombre del aeropuerto debe tener entre 3 y 150 caracteres.');
  }

  return { errors, data };
}

/**
 * Validación para creación y actualización de Aeronaves (/api/aviones).
 */
function validateAvion(body = {}, { isUpdate = false } = {}) {
  const errors = [];
  const rawEstado = clean(body.estado || 'OPERATIVO').toUpperCase();
  const rawCapacidad = clean(body.capacidad_asientos !== undefined ? body.capacidad_asientos : body.capacidad);
  const rawBase = clean(body.id_base_asignada !== undefined ? body.id_base_asignada : body.id_base);

  const data = {
    matricula: clean(body.matricula).toUpperCase(),
    modelo: clean(body.modelo),
    capacidad_asientos: rawCapacidad,
    id_base_asignada: rawBase,
    estado: VALID_AVION_STATES.includes(rawEstado) ? rawEstado : 'OPERATIVO',
  };

  const required = {
    ...(isUpdate && !data.matricula ? {} : { matricula: 'matrícula' }),
    modelo: 'modelo',
    capacidad_asientos: 'capacidad de asientos',
    id_base_asignada: 'base asignada',
  };

  const missing = Object.keys(required).filter((k) => data[k] === '');
  if (missing.length) {
    errors.push(`Campos obligatorios vacíos: ${missing.map((k) => required[k]).join(', ')}.`);
    return { errors, data };
  }

  if (data.matricula && !/^[A-Z0-9-]{3,20}$/.test(data.matricula)) {
    errors.push('La matrícula debe estar en mayúsculas y contener entre 3 y 20 caracteres alfanuméricos o guiones (ej. HK-5432).');
  }
  if (data.modelo.length < 2 || data.modelo.length > 50) {
    errors.push('El modelo de la aeronave debe tener entre 2 y 50 caracteres.');
  }
  if (!VALID_AVION_STATES.includes(rawEstado)) {
    errors.push('El estado de la aeronave debe ser OPERATIVO, EN_MANTENIMIENTO o FUERA_SERVICIO.');
  }
  const capNum = Number(data.capacidad_asientos);
  if (!PATTERNS.digits.test(data.capacidad_asientos) || !Number.isInteger(capNum) || capNum <= 0 || capNum > 1000) {
    errors.push('La capacidad de asientos debe ser un número entero positivo (entre 1 y 1000).');
  } else {
    data.capacidad_asientos = capNum;
  }

  if (!PATTERNS.digits.test(data.id_base_asignada) || Number(data.id_base_asignada) <= 0) {
    errors.push('Selecciona una base asignada válida.');
  } else {
    data.id_base_asignada = Number(data.id_base_asignada);
  }

  return { errors, data };
}

/**
 * Validación para `pilotos` (/api/pilotos).
 */
function validatePiloto(body = {}, { isUpdate = false } = {}) {
  const errors = [];
  const rawPersona = clean(body.id_persona);
  const rawHoras = clean(body.horas_vuelo !== undefined ? body.horas_vuelo : '0');
  const data = {
    id_persona: rawPersona,
    licencia_numero: clean(body.licencia_numero).toUpperCase(),
    horas_vuelo: rawHoras,
  };

  const missing = [];
  if (!isUpdate && !data.id_persona) missing.push('persona');
  if (!data.licencia_numero) missing.push('número de licencia');
  if (rawHoras === '') missing.push('horas de vuelo');

  if (missing.length) {
    errors.push(`Campos obligatorios vacíos: ${missing.join(', ')}.`);
    return { errors, data };
  }

  if (!isUpdate) {
    if (!PATTERNS.digits.test(data.id_persona) || Number(data.id_persona) <= 0) {
      errors.push('Selecciona una persona válida para asignar como piloto.');
    } else {
      data.id_persona = Number(data.id_persona);
    }
  }

  if (!/^[A-Z0-9-]{4,50}$/.test(data.licencia_numero)) {
    errors.push('La licencia debe tener entre 4 y 50 caracteres (letras mayúsculas, números y guiones, ej. ATPL-98234).');
  }

  const horasNum = Number(rawHoras);
  if (!PATTERNS.digits.test(rawHoras) || !Number.isInteger(horasNum) || horasNum < 0) {
    errors.push('Las horas de vuelo deben ser un número entero mayor o igual a 0.');
  } else {
    data.horas_vuelo = horasNum;
  }

  return { errors, data };
}

/**
 * Validación para `tripulantes` (/api/tripulantes).
 */
function validateTripulante(body = {}, { isUpdate = false } = {}) {
  const errors = [];
  const rawPersona = clean(body.id_persona);
  const data = {
    id_persona: rawPersona,
    rango: clean(body.rango),
    certificado_medico: clean(body.certificado_medico).toUpperCase(),
  };

  const missing = [];
  if (!isUpdate && !data.id_persona) missing.push('persona');
  if (!data.rango) missing.push('rango');
  if (!data.certificado_medico) missing.push('certificado médico');

  if (missing.length) {
    errors.push(`Campos obligatorios vacíos: ${missing.join(', ')}.`);
    return { errors, data };
  }

  if (!isUpdate) {
    if (!PATTERNS.digits.test(data.id_persona) || Number(data.id_persona) <= 0) {
      errors.push('Selecciona una persona válida para asignar como tripulante.');
    } else {
      data.id_persona = Number(data.id_persona);
    }
  }

  if (data.rango.length < 3 || data.rango.length > 50) {
    errors.push('El rango debe tener entre 3 y 50 caracteres (ej. Jefe de Cabina, Sobrecargo).');
  }
  if (data.certificado_medico.length < 3 || data.certificado_medico.length > 50) {
    errors.push('El certificado médico debe tener entre 3 y 50 caracteres (ej. CM-2026-001).');
  }

  return { errors, data };
}

/**
 * Validación para `vuelos` (/api/vuelos).
 */
function validateVuelo(body = {}) {
  const errors = [];
  const rawEstado = clean(body.estado || 'PROGRAMADO').toUpperCase();
  const normalizeTime = (t) => (t && t.length === 5 ? `${t}:00` : t);

  const data = {
    codigo_vuelo: clean(body.codigo_vuelo).toUpperCase(),
    id_origen: clean(body.id_origen),
    id_destino: clean(body.id_destino),
    fecha_salida: clean(body.fecha_salida),
    hora_salida: normalizeTime(clean(body.hora_salida)),
    fecha_llegada: clean(body.fecha_llegada),
    hora_llegada: normalizeTime(clean(body.hora_llegada)),
    id_avion: clean(body.id_avion),
    id_piloto: clean(body.id_piloto),
    estado: VALID_VUELO_STATES.includes(rawEstado) ? rawEstado : 'PROGRAMADO',
  };

  const required = {
    codigo_vuelo: 'código de vuelo',
    id_origen: 'base de origen',
    id_destino: 'base de destino',
    fecha_salida: 'fecha de salida',
    hora_salida: 'hora de salida',
    fecha_llegada: 'fecha de llegada',
    hora_llegada: 'hora de llegada',
    id_avion: 'aeronave',
    id_piloto: 'piloto asignado',
  };

  const missing = Object.keys(required).filter((k) => data[k] === '');
  if (missing.length) {
    errors.push(`Campos obligatorios vacíos: ${missing.map((k) => required[k]).join(', ')}.`);
    return { errors, data };
  }

  if (!/^[A-Z0-9-]{3,20}$/.test(data.codigo_vuelo)) {
    errors.push('El código de vuelo debe tener entre 3 y 20 caracteres alfanuméricos en mayúsculas (ej. AG-104).');
  }
  if (!PATTERNS.digits.test(data.id_origen) || Number(data.id_origen) <= 0) {
    errors.push('Selecciona una base de origen válida.');
  }
  if (!PATTERNS.digits.test(data.id_destino) || Number(data.id_destino) <= 0) {
    errors.push('Selecciona una base de destino válida.');
  }
  if (data.id_origen === data.id_destino) {
    errors.push('La base de destino debe ser distinta a la base de origen.');
  }
  if (!PATTERNS.date.test(data.fecha_salida)) {
    errors.push('La fecha de salida debe tener el formato YYYY-MM-DD.');
  }
  if (!PATTERNS.time.test(data.hora_salida)) {
    errors.push('La hora de salida debe tener un formato válido (HH:MM).');
  }
  if (!PATTERNS.date.test(data.fecha_llegada)) {
    errors.push('La fecha de llegada debe tener el formato YYYY-MM-DD.');
  }
  if (!PATTERNS.time.test(data.hora_llegada)) {
    errors.push('La hora de llegada debe tener un formato válido (HH:MM).');
  }
  if (
    PATTERNS.date.test(data.fecha_salida) &&
    PATTERNS.time.test(data.hora_salida) &&
    PATTERNS.date.test(data.fecha_llegada) &&
    PATTERNS.time.test(data.hora_llegada)
  ) {
    const dep = new Date(`${data.fecha_salida}T${data.hora_salida}`);
    const arr = new Date(`${data.fecha_llegada}T${data.hora_llegada}`);
    if (Number.isNaN(dep.getTime()) || Number.isNaN(arr.getTime()) || arr <= dep) {
      errors.push('La fecha y hora de llegada deben ser posteriores a la fecha y hora de salida.');
    }
  }
  if (!PATTERNS.digits.test(data.id_avion) || Number(data.id_avion) <= 0) {
    errors.push('Selecciona una aeronave válida.');
  }
  if (!PATTERNS.digits.test(data.id_piloto) || Number(data.id_piloto) <= 0) {
    errors.push('Selecciona un piloto válido.');
  }
  if (!VALID_VUELO_STATES.includes(rawEstado)) {
    errors.push('El estado del vuelo debe ser PROGRAMADO, EN_VUELO, COMPLETADO o CANCELADO.');
  }

  data.id_origen = Number(data.id_origen);
  data.id_destino = Number(data.id_destino);
  data.id_avion = Number(data.id_avion);
  data.id_piloto = Number(data.id_piloto);

  return { errors, data };
}

/**
 * Validación para `asignacion_tripulacion` (/api/asignaciones).
 */
function validateAsignacion(body = {}) {
  const errors = [];
  const data = {
    id_vuelo: clean(body.id_vuelo),
    id_tripulante: clean(body.id_tripulante),
    rol_en_vuelo: clean(body.rol_en_vuelo || 'Sobrecargo'),
    nuevo_id_tripulante: clean(body.nuevo_id_tripulante),
  };

  const missing = [];
  if (!data.id_vuelo) missing.push('vuelo');
  if (!data.id_tripulante) missing.push('tripulante');
  if (!data.rol_en_vuelo) missing.push('rol en vuelo');

  if (missing.length) {
    errors.push(`Campos obligatorios vacíos: ${missing.join(', ')}.`);
    return { errors, data };
  }

  if (!PATTERNS.digits.test(data.id_vuelo) || Number(data.id_vuelo) <= 0) {
    errors.push('Selecciona un vuelo válido.');
  }
  if (!PATTERNS.digits.test(data.id_tripulante) || Number(data.id_tripulante) <= 0) {
    errors.push('Selecciona un tripulante válido.');
  }
  if (data.nuevo_id_tripulante && (!PATTERNS.digits.test(data.nuevo_id_tripulante) || Number(data.nuevo_id_tripulante) <= 0)) {
    errors.push('Selecciona un nuevo tripulante válido para la reasignación.');
  }
  if (data.rol_en_vuelo.length < 3 || data.rol_en_vuelo.length > 50) {
    errors.push('El rol en vuelo debe tener entre 3 y 50 caracteres.');
  }

  data.id_vuelo = Number(data.id_vuelo);
  data.id_tripulante = Number(data.id_tripulante);
  data.nuevo_id_tripulante = data.nuevo_id_tripulante ? Number(data.nuevo_id_tripulante) : null;

  return { errors, data };
}

module.exports = {
  PATTERNS,
  VALID_USER_STATES,
  VALID_AVION_STATES,
  VALID_VUELO_STATES,
  validateLogin,
  validateRegister,
  validateForgot,
  validateReset,
  validateUserCreate,
  validateCreateUser: validateUserCreate,
  validateUserUpdate,
  validateUpdateUser: validateUserUpdate,
  validatePersona,
  validateRole,
  validateBase,
  validateAvion,
  validatePiloto,
  validateTripulante,
  validateVuelo,
  validateAsignacion,
};
