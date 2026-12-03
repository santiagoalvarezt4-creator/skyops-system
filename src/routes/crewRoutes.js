const { Router } = require('express');
const crewController = require('../controllers/crewController');
const { hasRole } = require('../middlewares/authMiddleware');

const router = Router();

// Pilotos
router.get('/api/pilotos', hasRole('ADMINISTRADOR'), crewController.listPilotos);
router.post('/api/pilotos', hasRole('ADMINISTRADOR'), crewController.createPiloto);
router.put('/api/pilotos/:id', hasRole('ADMINISTRADOR'), crewController.updatePiloto);

// Tripulantes
router.get('/api/tripulantes', hasRole('ADMINISTRADOR'), crewController.listTripulantes);
router.post('/api/tripulantes', hasRole('ADMINISTRADOR'), crewController.createTripulante);
router.put('/api/tripulantes/:id', hasRole('ADMINISTRADOR'), crewController.updateTripulante);

module.exports = router;
