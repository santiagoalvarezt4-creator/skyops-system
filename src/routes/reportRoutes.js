const { Router } = require('express');
const reportController = require('../controllers/reportController');
const { hasRole } = require('../middlewares/authMiddleware');

const router = Router();

router.get('/admin/reportes', hasRole('ADMINISTRADOR'), reportController.showReportsPage);
router.get('/api/reportes', hasRole('ADMINISTRADOR'), reportController.generateReport);

module.exports = router;
