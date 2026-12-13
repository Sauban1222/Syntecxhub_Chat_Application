import mongoose, { Schema } from 'mongoose';

export interface IChatRoomDoc {
  _id: mongoose.Types.ObjectId;
  name: string;
  description: string;
  topic: string;
  createdBy: mongoose.Types.ObjectId | null;
  members: mongoose.Types.ObjectId[];
  conversation: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const chatRoomSchema = new Schema<IChatRoomDoc>(
  {
    name: { type: String, required: true, unique: true, trim: true, minlength: 2, maxlength: 64 },
    description: { type: String, default: '', maxlength: 300 },
    topic: { type: String, default: 'General', maxlength: 48 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    members: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    conversation: { type: Schema.Types.ObjectId, ref: 'Conversation', required: true },
  },
  { timestamps: true }
);

chatRoomSchema.index({ name: 'text', description: 'text', topic: 'text' });

export const ChatRoomModel =
  mongoose.models.ChatRoom || mongoose.model<IChatRoomDoc>('ChatRoom', chatRoomSchema);
