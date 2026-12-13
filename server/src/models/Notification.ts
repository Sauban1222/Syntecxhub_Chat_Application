import mongoose, { Schema } from 'mongoose';

export type NotificationType =
  | 'message'
  | 'group_invite'
  | 'group_message'
  | 'room_activity'
  | 'system';

export interface INotificationDoc {
  _id: mongoose.Types.ObjectId;
  recipient: mongoose.Types.ObjectId;
  sender?: mongoose.Types.ObjectId | null;
  type: NotificationType;
  message: string;
  relatedConversation?: mongoose.Types.ObjectId | null;
  isRead: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const notificationSchema = new Schema<INotificationDoc>(
  {
    recipient: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    sender: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    type: {
      type: String,
      enum: ['message', 'group_invite', 'group_message', 'room_activity', 'system'],
      required: true,
    },
    message: { type: String, required: true, maxlength: 240 },
    relatedConversation: { type: Schema.Types.ObjectId, ref: 'Conversation', default: null },
    isRead: { type: Boolean, default: false },
  },
  { timestamps: true }
);

notificationSchema.index({ recipient: 1, isRead: 1, createdAt: -1 });

export const NotificationModel =
  mongoose.models.Notification ||
  mongoose.model<INotificationDoc>('Notification', notificationSchema);
