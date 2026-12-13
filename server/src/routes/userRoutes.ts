import { Router } from 'express';
import {
  getUserById,
  listUsers,
  updatePassword,
  updateProfile,
} from '../controllers/userController.ts';
import { requireAuth } from '../middleware/auth.ts';

const router = Router();

router.use(requireAuth);
router.get('/', listUsers);
router.put('/profile', updateProfile);
router.put('/password', updatePassword);
router.get('/:id', getUserById);

export default router;
