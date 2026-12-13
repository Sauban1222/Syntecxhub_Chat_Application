import type { NextFunction, Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import { dataStore } from '../services/dataStore.ts';
import { getSocketServer } from '../services/socketEmitter.ts';
import { AppError } from '../utils/errors.ts';
import { createConversationSchema } from '../validators/schemas.ts';

export async function listConversations(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawType = typeof req.query.type === 'string' ? req.query.type : undefined;
    const typeFilter =
      rawType === 'private' || rawType === 'group' || rawType === 'room'
        ? rawType
        : undefined;

    const conversations = await dataStore.listConversationsForUser(req.user!.id, typeFilter);
    res.json({ success: true, conversations });
  } catch (err) {
    next(err);
  }
}

export async function createOrGetConversation(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { participantId } = createConversationSchema.parse(req.body);
    const conversation = await dataStore.getOrCreatePrivateConversation(
      req.user!.id,
      participantId
    );
    res.status(200).json({ success: true, conversation });
  } catch (err) {
    next(err);
  }
}

export async function getConversationById(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const conversationId = String(req.params.id);
    const allowed = await dataStore.isUserInConversation(conversationId, req.user!.id);
    if (!allowed) {
      throw new AppError('You do not have access to this conversation', 403, 'FORBIDDEN');
    }
    const conversation = await dataStore.hydrateConversationById(
      conversationId,
      req.user!.id
    );
    res.json({ success: true, conversation });
  } catch (err) {
    next(err);
  }
}

export async function getConversationMessages(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const conversationId = String(req.params.id);
    const page = typeof req.query.page === 'string' ? Number(req.query.page) : 1;
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 40;
    const search = typeof req.query.search === 'string' ? req.query.search : '';

    const [data, typingUsers] = await Promise.all([
      dataStore.getMessages(conversationId, req.user!.id, {
        page: Number.isFinite(page) ? page : 1,
        limit: Number.isFinite(limit) ? limit : 40,
        search,
      }),
      dataStore.getTypingUsers(conversationId, req.user!.id),
    ]);

    res.json({ success: true, ...data, typingUsers });
  } catch (err) {
    next(err);
  }
}

export async function markConversationRead(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const conversationId = String(req.params.id);
    const { updatedMessageIds } = await dataStore.markConversationRead(
      conversationId,
      req.user!.id
    );

    const io = getSocketServer();
    if (io && updatedMessageIds.length > 0) {
      io.to(`conv:${conversationId}`).emit('message_read', {
        conversationId,
        readerId: req.user!.id,
        messageIds: updatedMessageIds,
      });
    }

    res.json({ success: true, updatedMessageIds });
  } catch (err) {
    next(err);
  }
}

export async function setTypingStatus(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const conversationId = String(req.params.id);
    const isTyping = Boolean(req.body?.isTyping);
    const sender = await dataStore.findUserById(req.user!.id);
    const senderName = sender?.name || req.user!.username;

    await dataStore.setTypingStatus(conversationId, req.user!.id, senderName, isTyping);

    const io = getSocketServer();
    if (io) {
      io.to(`conv:${conversationId}`).emit(isTyping ? 'typing_start' : 'typing_stop', {
        conversationId,
        userId: req.user!.id,
        username: req.user!.username,
        name: senderName,
      });
    }

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}
