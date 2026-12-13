import { Router } from 'express';
import {
  createOrGetConversation,
  getConversationById,
  getConversationMessages,
  listConversations,
  markConversationRead,
  setTypingStatus,
} from '../controllers/conversationController.ts';
import { requireAuth } from '../middleware/auth.ts';

const router = Router();

router.use(requireAuth);
router.get('/', listConversations);
router.post('/', createOrGetConversation);
router.get('/:id', getConversationById);
router.get('/:id/messages', getConversationMessages);
router.put('/:id/read', markConversationRead);
router.post('/:id/typing', setTypingStatus);

export default router;
