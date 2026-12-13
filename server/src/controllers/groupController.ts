import type { NextFunction, Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import { dataStore } from '../services/dataStore.ts';
import { getSocketServer } from '../services/socketEmitter.ts';
import { AppError } from '../utils/errors.ts';
import { isSafeMediaUrl } from '../utils/sanitize.ts';
import {
  addGroupMembersSchema,
  createGroupSchema,
  updateGroupSchema,
} from '../validators/schemas.ts';

export async function createGroup(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsed = createGroupSchema.parse(req.body);
    if (parsed.image && !isSafeMediaUrl(parsed.image)) {
      throw new AppError('Invalid group image URL', 400);
    }

    const group = await dataStore.createGroup({
      name: parsed.name,
      description: parsed.description,
      image: parsed.image,
      adminId: req.user!.id,
      memberIds: parsed.memberIds,
    });

    const io = getSocketServer();
    if (io && group) {
      for (const member of group.members) {
        if (member.id !== req.user!.id) {
          const notification = await dataStore.createNotification({
            recipientId: member.id,
            senderId: req.user!.id,
            type: 'group_invite',
            message: `You were added to group "${group.name}"`,
            relatedConversationId: group.conversationId,
          });
          if (notification) {
            io.to(`user:${member.id}`).emit('notification_received', { notification });
          }
        }
        io.to(`user:${member.id}`).emit('group_updated', {
          group,
          conversationId: group.conversationId,
        });
      }
    }

    res.status(201).json({ success: true, group });
  } catch (err) {
    next(err);
  }
}

export async function listGroups(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const groups = await dataStore.listGroupsForUser(req.user!.id);
    res.json({ success: true, groups });
  } catch (err) {
    next(err);
  }
}

export async function getGroup(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const group = await dataStore.getGroupById(String(req.params.id), req.user!.id);
    res.json({ success: true, group });
  } catch (err) {
    next(err);
  }
}

export async function updateGroup(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsed = updateGroupSchema.parse(req.body);
    if (parsed.image !== undefined && !isSafeMediaUrl(parsed.image)) {
      throw new AppError('Invalid group image URL', 400);
    }

    const group = await dataStore.updateGroup(String(req.params.id), req.user!.id, parsed);
    const io = getSocketServer();
    if (io && group) {
      io.to(`conv:${group.conversationId}`).emit('group_updated', {
        group,
        conversationId: group.conversationId,
      });
    }

    res.json({ success: true, group });
  } catch (err) {
    next(err);
  }
}

export async function addGroupMembers(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsed = addGroupMembersSchema.parse(req.body);
    const { group, addedUserIds } = await dataStore.addGroupMembers(
      String(req.params.id),
      req.user!.id,
      parsed.memberIds
    );

    const io = getSocketServer();
    if (io && group) {
      for (const uid of addedUserIds) {
        const notification = await dataStore.createNotification({
          recipientId: uid,
          senderId: req.user!.id,
          type: 'group_invite',
          message: `You were added to group "${group.name}"`,
          relatedConversationId: group.conversationId,
        });
        if (notification) {
          io.to(`user:${uid}`).emit('notification_received', { notification });
        }
        io.to(`user:${uid}`).emit('group_updated', {
          group,
          conversationId: group.conversationId,
        });
      }
      io.to(`conv:${group.conversationId}`).emit('group_updated', {
        group,
        conversationId: group.conversationId,
      });
    }

    res.json({ success: true, group, addedUserIds });
  } catch (err) {
    next(err);
  }
}

export async function removeGroupMember(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const targetUserId = String(req.params.userId);
    const result = await dataStore.removeGroupMember(
      String(req.params.id),
      req.user!.id,
      targetUserId
    );

    const io = getSocketServer();
    if (io) {
      io.to(`user:${targetUserId}`).emit('group_removed', {
        groupId: String(req.params.id),
        conversationId: result.conversationId,
      });
      if (result.group) {
        io.to(`conv:${result.conversationId}`).emit('group_updated', {
          group: result.group,
          conversationId: result.conversationId,
        });
      }
    }

    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}
