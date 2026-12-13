import { Router } from 'express';
import {
  addGroupMembers,
  createGroup,
  getGroup,
  listGroups,
  removeGroupMember,
  updateGroup,
} from '../controllers/groupController.ts';
import { requireAuth } from '../middleware/auth.ts';

const router = Router();

router.use(requireAuth);
router.post('/', createGroup);
router.get('/', listGroups);
router.get('/:id', getGroup);
router.put('/:id', updateGroup);
router.post('/:id/members', addGroupMembers);
router.delete('/:id/members/:userId', removeGroupMember);

export default router;
