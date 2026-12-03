const express = require('express');
const router = express.Router();
const RecommendationController = require('../controllers/recommendationController');
const { recommendationRateLimiter } = require('../middleware/authMiddleware');

// Halaman form input baru
router.get('/baru', RecommendationController.getForm);

// Submit form & hitung SAW (dilindungi rate limiter 30 req/menit/IP)
router.post('/hitung', recommendationRateLimiter, RecommendationController.postCalculate);

// Halaman hasil rekomendasi & rincian matriks
router.get('/hasil/:id', RecommendationController.getResult);

module.exports = router;
