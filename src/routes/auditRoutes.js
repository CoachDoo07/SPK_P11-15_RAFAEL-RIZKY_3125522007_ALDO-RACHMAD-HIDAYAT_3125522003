const express = require('express');
const router = express.Router();
const AuditController = require('../controllers/auditController');
const { requireAdmin } = require('../middleware/authMiddleware');

// Halaman log audit hanya untuk admin
router.get('/', requireAdmin, AuditController.getIndex);

module.exports = router;
