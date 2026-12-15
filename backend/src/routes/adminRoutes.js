import { Router } from 'express';
import {
  adminLogin,
  authenticateAdmin,
  getAdminDashboard,
  getAdminConversations,
  clearAdminConversation,
  clearUserAllChats,
} from '../controllers/adminController.js';

const router = Router();

router.post('/login', adminLogin);
router.get('/dashboard', authenticateAdmin, getAdminDashboard);
router.get('/conversations', authenticateAdmin, getAdminConversations);
router.delete('/conversations/:conversationId/messages', authenticateAdmin, clearAdminConversation);
router.delete('/users/:userId/messages', authenticateAdmin, clearUserAllChats);

export default router;
