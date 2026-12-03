const express = require('express');
const router = express.Router();
const AuthController = require('../controllers/authController');
const { loginRateLimiter } = require('../middleware/authMiddleware');

router.get('/login', AuthController.getLogin);
router.post('/login', loginRateLimiter, AuthController.postLogin);
router.post('/logout', AuthController.logout);

module.exports = router;
