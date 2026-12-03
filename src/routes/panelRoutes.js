const { Router } = require('express');
const panel = require('../controllers/panelController');
const { hasRole } = require('../middlewares/authMiddleware');

const router = Router();

router.get('/admin/dashboard', hasRole('ADMINISTRADOR'), panel.adminDashboard);

// Portal operativo compartido para PILOTO y TRIPULANTE (bloqueado a /admin/*)
router.get('/piloto/portal', hasRole('PILOTO', 'TRIPULANTE'), panel.pilotoPortal);
router.post('/piloto/vuelos/:id/iniciar', hasRole('PILOTO'), panel.iniciarVuelo);
router.post('/piloto/vuelos/:id/finalizar', hasRole('PILOTO'), panel.finalizarVuelo);

module.exports = router;
