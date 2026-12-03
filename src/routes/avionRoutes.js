const { Router } = require('express');
const avionController = require('../controllers/avionController');
const { hasRole } = require('../middlewares/authMiddleware');

const router = Router();

router.get('/api/aviones', hasRole('ADMINISTRADOR'), avionController.listAviones);
router.post('/api/aviones', hasRole('ADMINISTRADOR'), avionController.createAvion);
router.put('/api/aviones/:id', hasRole('ADMINISTRADOR'), avionController.updateAvion);
router.post('/api/aviones/toggle-status/:id', hasRole('ADMINISTRADOR'), avionController.toggleStatus);

module.exports = router;

