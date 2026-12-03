const { Router } = require('express');
const flightController = require('../controllers/flightController');
const { hasRole } = require('../middlewares/authMiddleware');

const router = Router();

// Vuelos
router.get('/api/vuelos', hasRole('ADMINISTRADOR'), flightController.listVuelos);
router.post('/api/vuelos', hasRole('ADMINISTRADOR'), flightController.createVuelo);
router.put('/api/vuelos/:id', hasRole('ADMINISTRADOR'), flightController.updateVuelo);
router.post('/api/vuelos/:id/estado', hasRole('ADMINISTRADOR'), flightController.changeVueloStatus);

// Asignación de Tripulación
router.get('/api/asignaciones', hasRole('ADMINISTRADOR'), flightController.listAsignaciones);
router.post('/api/asignaciones', hasRole('ADMINISTRADOR'), flightController.createAsignacion);
router.put(
  '/api/asignaciones/:id_vuelo/:id_tripulante',
  hasRole('ADMINISTRADOR'),
  flightController.updateAsignacion
);

module.exports = router;
