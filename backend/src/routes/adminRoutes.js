import { Router } from 'express';
import {
  adminLogin,
  authenticateAdmin,
  getAdminDashboard,
} from '../controllers/adminController.js';

const router = Router();

router.post('/login', adminLogin);
router.get('/dashboard', authenticateAdmin, getAdminDashboard);

export default router;
