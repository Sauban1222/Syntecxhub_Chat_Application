import mongoose, { Schema } from 'mongoose';

export interface IGroupDoc {
  _id: mongoose.Types.ObjectId;
  name: string;
  description: string;
  image: string;
  admin: mongoose.Types.ObjectId;
  members: mongoose.Types.ObjectId[];
  conversation: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const groupSchema = new Schema<IGroupDoc>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    description: { type: String, default: '', maxlength: 300 },
    image: { type: String, default: '' },
    admin: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    members: [{ type: Schema.Types.ObjectId, ref: 'User', required: true }],
    conversation: { type: Schema.Types.ObjectId, ref: 'Conversation', required: true },
  },
  { timestamps: true }
);

groupSchema.index({ members: 1 });
groupSchema.index({ name: 'text', description: 'text' });

export const GroupModel =
  mongoose.models.Group || mongoose.model<IGroupDoc>('Group', groupSchema);
