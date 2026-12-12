import { Router } from 'express';
import { searchGifs } from '../controllers/gifController.js';
import { authenticateRequest } from '../middleware/auth.js';

const router = Router();

router.use(authenticateRequest);
router.get('/', searchGifs);

export default router;
