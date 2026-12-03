const { Router } = require('express');
const roleController = require('../controllers/roleController');
const { hasRole } = require('../middlewares/authMiddleware');

const router = Router();

router.get('/api/roles', hasRole('ADMINISTRADOR'), roleController.listRoles);
router.post('/api/roles', hasRole('ADMINISTRADOR'), roleController.createRole);
router.put('/api/roles/:id', hasRole('ADMINISTRADOR'), roleController.updateRole);

module.exports = router;
