# Syntecx Chat — Real-Time Messaging Platform

**Repository:** `Syntecxhub_Chat_Application`  
**Internship:** Syntecxhub Week 4 · Project 3 — Real-Time Chat Application

Syntecx Chat is a full-stack, production-grade real-time messaging application built on the MERN stack (MongoDB, Express.js, React, Node.js) with TypeScript, Socket.io, Tailwind CSS, JWT authentication, and responsive Light/Dark themes.

---

## Key Features

- **Secure Authentication & Sessions**: Registration with duplicate email/username prevention, bcrypt password hashing, login via email or username, HttpOnly cookie + JWT authentication, and two-step password recovery.
- **Private 1-to-1 Messaging**: User discovery directory, instant message delivery via Socket.io, persisted history with pagination, online/offline presence, typing indicators, read receipts, message editing, deletion, and reply threads.
- **Group Conversations & Role Permissions**: Create groups with custom names, descriptions, and images; administrator controls to edit group info, add members, or remove members; ability for any member to leave.
- **Public Chat Rooms**: Browse topic-based rooms, create new rooms, join/leave membership enforcement, and live room messaging.
- **Media & Document Attachments**: Validated file uploads (up to 5 MB) with Cloudinary integration when configured and path-confined local storage fallback.
- **Notifications & Global Search**: Real-time alerts for direct messages, group invitations, and room activity alongside debounced global search across users, conversations, rooms, and messages.
- **Responsive Design & Theme Switch**: Dedicated desktop 3-pane layout, compact mobile navigation, and persistent Light/Dark mode.

---

## Technology Stack

**Frontend**
- React 19, TypeScript, Vite, Tailwind CSS v4
- React Router DOM, Axios, Socket.io Client, Lucide React Icons

**Backend**
- Node.js, Express.js, TypeScript, Socket.io
- MongoDB & Mongoose (with automatic local server-persisted fallback when `MONGODB_URI` is unset)
- `bcryptjs`, `jsonwebtoken`, `zod`, `helmet`, `cors`, `express-rate-limit`, `multer`, `cloudinary`

---

## Project Structure

```text
Syntecxhub_Chat_Application/
├── client/
│   └── .env.example
├── server/
│   ├── .env.example
│   └── src/
│       ├── config/          # Environment, MongoDB connection, Cloudinary setup
│       ├── controllers/     # Auth, Users, Conversations, Messages, Groups, Rooms, Notifications, Search, Uploads
│       ├── middleware/      # JWT/cookie auth + CSRF, rate limiting, multer upload validation, error handler
│       ├── models/          # Mongoose schemas (User, Conversation, Message, Group, ChatRoom, Notification)
│       ├── routes/          # Modular Express API routers
│       ├── services/        # Data repository layer & Socket.io emitter
│       ├── sockets/         # Authenticated Socket.io event handlers & presence tracking
│       ├── tests/           # Integration tests (REST + real Socket.io)
│       ├── utils/           # JWT, error classes, DTO sanitizers
│       ├── validators/      # Zod schemas preventing NoSQL operator injection
│       ├── app.ts
│       └── server.ts
├── src/                     # React + Vite TypeScript frontend
│   ├── assets/
│   ├── components/
│   ├── context/
│   ├── hooks/
│   ├── layouts/
│   ├── pages/
│   ├── services/
│   ├── socket/
│   ├── types/
│   ├── utils/
│   ├── App.tsx
│   └── main.tsx
├── server.ts                # Root full-stack entry point
├── .env.example
└── package.json
```

---

## Installation & Local Setup

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env` and populate your values:
   - `MONGODB_URI`: Your MongoDB Atlas connection string (if omitted in local preview, the server persists records to `.data/syntecx-db.json` so all features remain testable immediately).
   - `JWT_SECRET`: Strong random string (`openssl rand -hex 32`).
   - `CLOUDINARY_*` (optional): Credentials for cloud image hosting.

3. **Run in development mode**
   ```bash
   npm run dev
   ```
   The Express API, Socket.io server, and Vite frontend run together on `http://localhost:3000`.

4. **Build for production**
   ```bash
   npm run build
   npm start
   ```

---

## Environment Variables

### Server (`server/.env.example`)
| Variable | Description |
| :--- | :--- |
| `PORT` | HTTP/Socket server port (default `3000`) |
| `NODE_ENV` | `development` or `production` |
| `MONGODB_URI` | MongoDB Atlas connection URI |
| `JWT_SECRET` | Secret key used to sign/verify JWT tokens |
| `JWT_EXPIRES_IN` | Token lifetime (e.g., `7d`) |
| `CLIENT_URL` | Primary deployed frontend origin |
| `CORS_ALLOWED_ORIGINS` | Comma-separated list of allowed origins |
| `CLOUDINARY_CLOUD_NAME` | Optional Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | Optional Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Optional Cloudinary API secret |

### Client (`client/.env.example`)
| Variable | Description |
| :--- | :--- |
| `VITE_API_URL` | Backend base URL when deployed separately (e.g., `https://api.example.com`) |
| `VITE_SOCKET_URL` | Socket.io server URL when deployed separately |

---

## Socket.io Architecture

Socket connections authenticate during the handshake via `socket.handshake.auth.token` or the `syntecx_token` HttpOnly cookie. On connect, users join their personal room (`user:<id>`) and authorized conversation rooms (`conv:<id>`).

- `join_conversation` / `leave_conversation` — Verifies conversation membership before subscribing to room broadcasts.
- `send_message` — Validates payload, persists to MongoDB, emits `receive_message`, updates conversation previews (`conversation_updated`), and dispatches `notification_received`.
- `typing_start` / `typing_stop` — Broadcasts ephemeral typing state to conversation participants.
- `message_read` — Updates unread counters and `readBy` receipts, emitting `message_read`.
- `user_online` / `user_offline` / `online_users_sync` — Tracks multi-tab socket presence accurately.

---

## REST API Overview

- **Auth**: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`
- **Users**: `GET /api/users`, `GET /api/users/:id`, `PUT /api/users/profile`, `PUT /api/users/password`
- **Conversations**: `GET /api/conversations`, `POST /api/conversations`, `GET /api/conversations/:id`, `GET /api/conversations/:id/messages`, `PUT /api/conversations/:id/read`
- **Messages**: `POST /api/messages`, `PUT /api/messages/:id`, `DELETE /api/messages/:id`
- **Groups**: `POST /api/groups`, `GET /api/groups`, `GET /api/groups/:id`, `PUT /api/groups/:id`, `POST /api/groups/:id/members`, `DELETE /api/groups/:id/members/:userId`
- **Rooms**: `GET /api/rooms`, `POST /api/rooms`, `POST /api/rooms/:id/join`, `POST /api/rooms/:id/leave`
- **Notifications & Utilities**: `GET /api/notifications`, `PUT /api/notifications/:id/read`, `PUT /api/notifications/read-all`, `GET /api/search`, `POST /api/uploads`

---

## Testing

Run the integration test suite (covering registration, login, private chats, real-time Socket.io delivery, read receipts, group RBAC, and chat rooms):

```bash
npm test
```

---

## Production Deployment (Vercel Hobby + MongoDB Atlas)

Syntecx Chat supports unified full-stack deployment on **Vercel** (`vercel.json` + `/api/index.ts`) using **MongoDB Atlas Free (M0)**:

1. **Database (MongoDB Atlas Free M0)**:
   - Create an M0 cluster, create a database user, and under **Network Access** allow `0.0.0.0/0` so Vercel serverless functions can connect.
   - Copy the `mongodb+srv://...` connection string.
2. **Deploy to Vercel**:
   - Import the repository in Vercel (Framework Preset: **Vite** — `vercel.json` handles `/api/*`, `/socket.io/*`, and SPA rewrites automatically).
   - Add these **Environment Variables** in Vercel Project Settings:
     - `NODE_ENV` = `production`
     - `MONGODB_URI` = your MongoDB Atlas SRV string
     - `JWT_SECRET` = strong random secret (`openssl rand -hex 32`)
     - `JWT_EXPIRES_IN` = `7d`
     - *(Optional, recommended for media uploads)* `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
     - Leave `VITE_API_URL` and `VITE_SOCKET_URL` blank for unified same-origin deployment on Vercel.
3. **Verify Live Deployment**:
   - Visit `https://<your-project>.vercel.app/api/health` and confirm `"database": "mongodb"`.
   - Note on serverless WebSockets: `api/index.ts` preserves the Socket.io handler where supported by the runtime and automatically pairs with MongoDB-backed cross-instance sync (`POST /api/conversations/:id/typing`, presence heartbeat, message & read-receipt sync) so real-time chat, typing indicators, notifications, and presence remain reliable across isolated Vercel Function instances.

