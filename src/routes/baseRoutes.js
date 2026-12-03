const { Router } = require('express');
const baseController = require('../controllers/baseController');
const { hasRole } = require('../middlewares/authMiddleware');

const router = Router();

router.get('/api/bases', hasRole('ADMINISTRADOR'), baseController.listBases);
router.post('/api/bases', hasRole('ADMINISTRADOR'), baseController.createBase);
router.put('/api/bases/:id', hasRole('ADMINISTRADOR'), baseController.updateBase);

module.exports = router;

