/** Ruta de inicio de cada rol tras autenticarse. */
const ROLE_HOME = {
  ADMINISTRADOR: '/admin/dashboard',
  PILOTO: '/piloto/portal',
  TRIPULANTE: '/piloto/portal',
};

const isApiRequest = (req) =>
  req.originalUrl.startsWith('/api/') ||
  req.xhr ||
  (req.headers.accept && req.headers.accept.includes('application/json'));

/** Exige sesión activa. Evita que el navegador cachee páginas protegidas. */
const isAuthenticated = (req, res, next) => {
  if (req.session.user) {
    res.set('Cache-Control', 'no-store');
    return next();
  }
  if (isApiRequest(req)) {
    return res.status(401).json({
      ok: false,
      title: 'Sesión expirada',
      message: 'Debes iniciar sesión para realizar esta operación.',
    });
  }
  req.session.flash = {
    icon: 'warning',
    title: 'Acceso restringido',
    text: 'Debes iniciar sesión para continuar.',
  };
  return res.redirect('/login');
};

/** Exige que el usuario autenticado tenga alguno de los roles indicados. */
const hasRole = (...roles) => [
  isAuthenticated,
  (req, res, next) => {
    if (roles.includes(req.session.user.rol)) return next();
    if (isApiRequest(req)) {
      return res.status(403).json({
        ok: false,
        title: 'Acceso denegado',
        message: 'Tu perfil no tiene autorización para realizar esta operación.',
      });
    }
    return res.status(403).render('errors/error', {
      title: 'Acceso denegado',
      code: 403,
      message: 'Tu perfil no tiene autorización para acceder a esta sección.',
    });
  },
];

/** Solo para invitados: si ya hay sesión, redirige al panel de su rol. */
const isGuest = (req, res, next) => {
  const user = req.session.user;
  if (user && ROLE_HOME[user.rol]) return res.redirect(ROLE_HOME[user.rol]);
  return next();
};

module.exports = { ROLE_HOME, isAuthenticated, hasRole, isGuest };
