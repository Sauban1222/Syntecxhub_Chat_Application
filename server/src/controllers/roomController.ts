import type { NextFunction, Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import { dataStore } from '../services/dataStore.ts';
import { getSocketServer } from '../services/socketEmitter.ts';
import { createRoomSchema } from '../validators/schemas.ts';

export async function listRooms(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const rooms = await dataStore.listRooms(req.user!.id, search);
    res.json({ success: true, rooms });
  } catch (err) {
    next(err);
  }
}

export async function createRoom(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsed = createRoomSchema.parse(req.body);
    const room = await dataStore.createRoom({
      name: parsed.name,
      description: parsed.description,
      topic: parsed.topic,
      creatorId: req.user!.id,
    });

    const io = getSocketServer();
    if (io && room) {
      io.emit('room_created', { room });
    }

    res.status(201).json({ success: true, room });
  } catch (err) {
    next(err);
  }
}

export async function joinRoom(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const room = await dataStore.joinRoom(String(req.params.id), req.user!.id);
    const io = getSocketServer();
    if (io && room) {
      io.to(`conv:${room.conversationId}`).emit('room_updated', { room });
    }
    res.json({ success: true, room });
  } catch (err) {
    next(err);
  }
}

export async function leaveRoom(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const room = await dataStore.leaveRoom(String(req.params.id), req.user!.id);
    const io = getSocketServer();
    if (io && room) {
      io.to(`conv:${room.conversationId}`).emit('room_updated', { room });
    }
    res.json({ success: true, room });
  } catch (err) {
    next(err);
  }
}
