import mongoose, { Schema } from 'mongoose';

export type ConversationType = 'private' | 'group' | 'room';

export interface IConversationTypingUser {
  userId: string;
  name: string;
  expiresAt: Date;
}

export interface IConversationDoc {
  _id: mongoose.Types.ObjectId;
  participants: mongoose.Types.ObjectId[];
  conversationType: ConversationType;
  group?: mongoose.Types.ObjectId | null;
  room?: mongoose.Types.ObjectId | null;
  lastMessage?: mongoose.Types.ObjectId | null;
  unreadCounts: Map<string, number>;
  typingUsers?: IConversationTypingUser[];
  createdAt: Date;
  updatedAt: Date;
}

const conversationSchema = new Schema<IConversationDoc>(
  {
    participants: [{ type: Schema.Types.ObjectId, ref: 'User', required: true }],
    conversationType: {
      type: String,
      enum: ['private', 'group', 'room'],
      required: true,
    },
    group: { type: Schema.Types.ObjectId, ref: 'Group', default: null },
    room: { type: Schema.Types.ObjectId, ref: 'ChatRoom', default: null },
    lastMessage: { type: Schema.Types.ObjectId, ref: 'Message', default: null },
    unreadCounts: {
      type: Map,
      of: Number,
      default: {},
    },
    typingUsers: {
      type: [
        {
          userId: { type: String, required: true },
          name: { type: String, required: true },
          expiresAt: { type: Date, required: true },
        },
      ],
      default: [],
    },
  },
  { timestamps: true }
);

conversationSchema.index({ participants: 1, updatedAt: -1 });
conversationSchema.index({ conversationType: 1, updatedAt: -1 });

export const ConversationModel =
  mongoose.models.Conversation ||
  mongoose.model<IConversationDoc>('Conversation', conversationSchema);
