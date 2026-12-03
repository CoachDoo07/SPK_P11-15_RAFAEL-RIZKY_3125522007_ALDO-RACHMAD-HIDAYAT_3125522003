const express = require('express');
const router = express.Router();
const ScenarioController = require('../controllers/scenarioController');
const { requireAdmin } = require('../middleware/authMiddleware');

// Halaman daftar & perbandingan skenario (dapat diakses publik/viewer/admin)
router.get('/', ScenarioController.getIndex);

// Buat atau salin skenario baru (Admin)
router.post('/buat', requireAdmin, ScenarioController.postCreate);

// Perbarui bobot satu skenario (Admin)
router.post('/:id/bobot', requireAdmin, ScenarioController.postUpdateWeights);

module.exports = router;
