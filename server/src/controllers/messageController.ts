import type { NextFunction, Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import { dataStore } from '../services/dataStore.ts';
import { getSocketServer } from '../services/socketEmitter.ts';
import { AppError } from '../utils/errors.ts';
import { isSafeMediaUrl } from '../utils/sanitize.ts';
import { editMessageSchema, sendMessageSchema } from '../validators/schemas.ts';

export async function sendMessage(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsed = sendMessageSchema.parse(req.body);
    for (const att of parsed.attachments) {
      if (!isSafeMediaUrl(att.url)) {
        throw new AppError('Invalid attachment URL', 400);
      }
    }

    const result = await dataStore.createMessage({
      senderId: req.user!.id,
      conversationId: parsed.conversationId,
      content: parsed.content,
      messageType:
        parsed.attachments.length > 0
          ? parsed.attachments[0].mimeType.startsWith('image/')
            ? 'image'
            : 'file'
          : parsed.messageType,
      attachments: parsed.attachments,
      replyTo: parsed.replyTo || null,
    });

    const io = getSocketServer();
    if (io) {
      io.to(`conv:${parsed.conversationId}`).emit('receive_message', {
        message: result.message,
      });

      for (const pid of result.participantIds) {
        io.to(`user:${pid}`).emit('conversation_updated', {
          conversationId: parsed.conversationId,
          lastMessage: result.message,
          senderId: req.user!.id,
        });

        if (pid !== req.user!.id) {
          const notifType =
            result.conversationType === 'group'
              ? 'group_message'
              : result.conversationType === 'room'
                ? 'room_activity'
                : 'message';
          const preview = result.message.content
            ? result.message.content.slice(0, 80)
            : 'Sent an attachment';
          const notification = await dataStore.createNotification({
            recipientId: pid,
            senderId: req.user!.id,
            type: notifType,
            message: `${result.message.sender.name}: ${preview}`,
            relatedConversationId: parsed.conversationId,
          });
          if (notification) {
            io.to(`user:${pid}`).emit('notification_received', { notification });
          }
        }
      }
    }

    res.status(201).json({ success: true, message: result.message });
  } catch (err) {
    next(err);
  }
}

export async function editMessage(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsed = editMessageSchema.parse(req.body);
    const updated = await dataStore.editMessage(
      String(req.params.id),
      req.user!.id,
      parsed.content
    );

    const io = getSocketServer();
    if (io) {
      io.to(`conv:${updated.conversationId}`).emit('message_updated', {
        message: updated,
      });
    }

    res.json({ success: true, message: updated });
  } catch (err) {
    next(err);
  }
}

export async function deleteMessage(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const deleted = await dataStore.deleteMessage(
      String(req.params.id),
      req.user!.id
    );

    const io = getSocketServer();
    if (io) {
      io.to(`conv:${deleted.conversationId}`).emit('message_deleted', {
        message: deleted,
      });
    }

    res.json({ success: true, message: deleted });
  } catch (err) {
    next(err);
  }
}
