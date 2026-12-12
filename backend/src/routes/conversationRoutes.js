import { Router } from 'express';
import {
  addGroupMembers,
  createGroupConversation,
  createOrGetConversation,
  getConversations,
  getMessages,
  markConversationRead,
  sendMessage,
  startAiConversation,
} from '../controllers/conversationController.js';
import { authenticateRequest } from '../middleware/auth.js';

const router = Router();

router.use(authenticateRequest);

router.get('/', getConversations);
router.post('/', createOrGetConversation);
router.post('/ai', startAiConversation);
router.post('/group', createGroupConversation);
router.post('/:conversationId/members', addGroupMembers);
router.get('/:conversationId/messages', getMessages);
router.post('/:conversationId/messages', sendMessage);
router.post('/:conversationId/read', markConversationRead);

export default router;
