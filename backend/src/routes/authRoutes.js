import { Router } from 'express';
import { getCurrentUser, login, register } from '../controllers/authController.js';
import { authenticateRequest } from '../middleware/auth.js';

const router = Router();

router.post('/register', register);
router.post('/login', login);
router.get('/me', authenticateRequest, getCurrentUser);

export default router;
