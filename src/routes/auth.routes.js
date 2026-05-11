const express = require('express');

const { getMe, login, logout, refreshToken, register } = require('../controllers/authController');
const { optionalAuth, protect } = require('../middleware/auth');
const validate = require('../middleware/validation');
const { loginValidation, refreshValidation, registerValidation } = require('../validators/authValidators');

const router = express.Router();

router.post('/register', optionalAuth, registerValidation, validate, register);
router.post('/login', loginValidation, validate, login);
router.post('/logout', protect, logout);
router.get('/me', protect, getMe);
router.post('/refresh', refreshValidation, validate, refreshToken);

module.exports = router;
