const { Router } = require('express');
const personaController = require('../controllers/personaController');
const { hasRole } = require('../middlewares/authMiddleware');

const router = Router();

router.get('/api/personas', hasRole('ADMINISTRADOR'), personaController.listPersonas);
router.post('/api/personas', hasRole('ADMINISTRADOR'), personaController.createPersona);
router.put('/api/personas/:id', hasRole('ADMINISTRADOR'), personaController.updatePersona);

module.exports = router;
