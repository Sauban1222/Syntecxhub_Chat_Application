import { Router } from 'express';
import {
  createRoom,
  joinRoom,
  leaveRoom,
  listRooms,
} from '../controllers/roomController.ts';
import { requireAuth } from '../middleware/auth.ts';

const router = Router();

router.use(requireAuth);
router.get('/', listRooms);
router.post('/', createRoom);
router.post('/:id/join', joinRoom);
router.post('/:id/leave', leaveRoom);

export default router;
