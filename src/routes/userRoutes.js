const { Router } = require('express');
const userController = require('../controllers/userController');
const { hasRole } = require('../middlewares/authMiddleware');

const router = Router();

router.get('/admin/usuarios', hasRole('ADMINISTRADOR'), userController.listUsers);
router.post('/admin/usuarios', hasRole('ADMINISTRADOR'), userController.createUser);
router.post('/admin/usuarios/update/:id', hasRole('ADMINISTRADOR'), userController.updateUser);
router.post('/admin/usuarios/toggle-status/:id', hasRole('ADMINISTRADOR'), userController.toggleStatus);

module.exports = router;

