import { Router } from 'express';
import { listUsers, updateProfile } from '../controllers/userController.js';
import { authenticateRequest } from '../middleware/auth.js';

const router = Router();

router.use(authenticateRequest);

router.get('/', listUsers);
router.put('/profile', updateProfile);

export default router;
