import mongoose, { Schema } from 'mongoose';

export interface IUserPrivacy {
  showOnlineStatus: boolean;
  showLastSeen: boolean;
  readReceipts: boolean;
}

export interface IUserDoc {
  _id: mongoose.Types.ObjectId;
  name: string;
  username: string;
  email: string;
  password: string;
  avatar: string;
  bio: string;
  isOnline: boolean;
  lastSeen: Date;
  privacy: IUserPrivacy;
  themePreference: 'light' | 'dark';
  resetTokenHash?: string | null;
  resetTokenExpires?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUserDoc>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    username: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      minlength: 3,
      maxlength: 32,
      match: /^[a-z0-9_.-]+$/,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: { type: String, required: true, select: false },
    avatar: { type: String, default: '' },
    bio: { type: String, default: 'Available on Syntecx Chat', maxlength: 240 },
    isOnline: { type: Boolean, default: false },
    lastSeen: { type: Date, default: () => new Date() },
    privacy: {
      showOnlineStatus: { type: Boolean, default: true },
      showLastSeen: { type: Boolean, default: true },
      readReceipts: { type: Boolean, default: true },
    },
    themePreference: { type: String, enum: ['light', 'dark'], default: 'light' },
    resetTokenHash: { type: String, default: null, select: false },
    resetTokenExpires: { type: Date, default: null, select: false },
  },
  { timestamps: true }
);

userSchema.index({ name: 'text', username: 'text', email: 'text' });

export const UserModel =
  mongoose.models.User || mongoose.model<IUserDoc>('User', userSchema);
