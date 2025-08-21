const express = require('express');
const router = express.Router();
const notificationController = require('../controllers/notificationController');
const auth = require('../middlewares/auth');
const authorizeRoles = require('../middlewares/role');

// Semua endpoint notifications memerlukan authentication
router.get('/', auth, authorizeRoles('admin', 'owner', 'kasir', 'pelanggan'), notificationController.getByUserId);
router.post('/', auth, authorizeRoles('admin', 'owner', 'kasir'), notificationController.create);
router.patch('/:id/read', auth, authorizeRoles('admin', 'owner', 'kasir', 'pelanggan'), notificationController.markAsRead);
router.delete('/:id', auth, authorizeRoles('admin', 'owner'), notificationController.remove);

module.exports = router; 