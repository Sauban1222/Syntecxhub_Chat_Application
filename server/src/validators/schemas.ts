import { z } from 'zod';

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(80),
    username: z
      .string()
      .trim()
      .toLowerCase()
      .min(3, 'Username must be at least 3 characters')
      .max(32)
      .regex(/^[a-z0-9_.-]+$/, 'Username may only contain letters, numbers, underscores, dots, and hyphens'),
    email: z.string().trim().toLowerCase().email('Please enter a valid email address'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128),
    confirmPassword: z.string().optional(),
    avatar: z.string().trim().max(500).optional(),
  })
  .refine((data) => !data.confirmPassword || data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const loginSchema = z.object({
  identifier: z.string().trim().min(2, 'Email or username is required').max(120),
  password: z.string().min(1, 'Password is required').max(128),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please enter a valid email address'),
});

export const resetPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please enter a valid email address'),
  resetToken: z.string().trim().min(6, 'Reset code is required').max(128),
  newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(80).optional(),
  bio: z.string().trim().max(240, 'Bio cannot exceed 240 characters').optional(),
  avatar: z.string().trim().max(500).optional(),
  themePreference: z.enum(['light', 'dark']).optional(),
  privacy: z
    .object({
      showOnlineStatus: z.boolean().optional(),
      showLastSeen: z.boolean().optional(),
      readReceipts: z.boolean().optional(),
    })
    .optional(),
});

export const updatePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128),
});

export const createConversationSchema = z.object({
  participantId: z.string().trim().min(1, 'Participant ID is required'),
});

export const sendMessageSchema = z.object({
  conversationId: z.string().trim().min(1, 'Conversation ID is required'),
  content: z.string().trim().max(4000).default(''),
  messageType: z.enum(['text', 'image', 'file', 'system']).default('text'),
  attachments: z
    .array(
      z.object({
        url: z.string().trim().min(1).max(600),
        name: z.string().trim().min(1).max(200),
        mimeType: z.string().trim().min(1).max(120),
        size: z.number().nonnegative().max(10 * 1024 * 1024),
      })
    )
    .max(5)
    .default([]),
  replyTo: z.string().trim().nullable().optional(),
});

export const editMessageSchema = z.object({
  content: z.string().trim().min(1, 'Message cannot be empty').max(4000),
});

export const createGroupSchema = z.object({
  name: z.string().trim().min(2, 'Group name must be at least 2 characters').max(80),
  description: z.string().trim().max(300).default(''),
  image: z.string().trim().max(500).default(''),
  memberIds: z.array(z.string().trim().min(1)).max(100).default([]),
});

export const updateGroupSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(300).optional(),
  image: z.string().trim().max(500).optional(),
});

export const addGroupMembersSchema = z.object({
  memberIds: z.array(z.string().trim().min(1)).min(1, 'Select at least one user').max(50),
});

export const createRoomSchema = z.object({
  name: z.string().trim().min(2, 'Room name must be at least 2 characters').max(64),
  description: z.string().trim().max(300).default(''),
  topic: z.string().trim().min(2).max(48).default('General'),
});
