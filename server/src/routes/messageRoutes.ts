import { Router } from 'express';
import {
  deleteMessage,
  editMessage,
  sendMessage,
} from '../controllers/messageController.ts';
import { requireAuth } from '../middleware/auth.ts';
import { messageRateLimiter } from '../middleware/rateLimit.ts';

const router = Router();

router.use(requireAuth);
router.post('/', messageRateLimiter, sendMessage);
router.put('/:id', editMessage);
router.delete('/:id', deleteMessage);

export default router;
