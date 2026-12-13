import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { io as createClient, type Socket } from 'socket.io-client';
import { createExpressApp } from '../app.ts';
import { dataStore, resetLocalStoreCache } from '../services/dataStore.ts';
import { initializeSocketIO } from '../sockets/index.ts';

let server: http.Server;
let baseUrl: string;
let tempDbPath: string;

async function apiRequest(
  endpoint: string,
  options: { method?: string; token?: string; body?: unknown } = {}
) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'SyntecxChat',
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  const res = await fetch(`${baseUrl}${endpoint}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
}

function connectTestSocket(token: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = createClient(baseUrl, {
      auth: { token },
      transports: ['websocket'],
      reconnection: false,
    });
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', (err) => reject(err));
  });
}

describe('Syntecx Chat Full-Stack Integration Tests', () => {
  before(async () => {
    process.env.DISABLE_RATE_LIMIT = 'true';
    tempDbPath = path.join(os.tmpdir(), `syntecx-test-${Date.now()}.json`);
    process.env.LOCAL_STORE_PATH = tempDbPath;
    resetLocalStoreCache();
    await dataStore.ensureDefaultRooms();

    const app = createExpressApp();
    server = http.createServer(app);
    initializeSocketIO(server);

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (tempDbPath && fs.existsSync(tempDbPath)) {
      fs.unlinkSync(tempDbPath);
    }
    delete process.env.LOCAL_STORE_PATH;
    delete process.env.DISABLE_RATE_LIMIT;
  });

  let aliceToken = '';
  let aliceId = '';
  let bobToken = '';
  let bobId = '';
  let charlieToken = '';
  let privateConvId = '';
  let groupId = '';

  test('1. Registers users, hashes passwords, and prevents duplicate accounts', async () => {
    const r1 = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Alice Vance',
        username: 'alice_v',
        email: 'alice@syntecx.dev',
        password: 'Password123!',
        confirmPassword: 'Password123!',
      },
    });
    assert.equal(r1.status, 201);
    assert.equal(r1.data.user.username, 'alice_v');
    assert.equal(r1.data.user.password, undefined);
    aliceToken = r1.data.token;
    aliceId = r1.data.user.id;

    const dupEmail = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Alice Two',
        username: 'alice_two',
        email: 'alice@syntecx.dev',
        password: 'Password123!',
        confirmPassword: 'Password123!',
      },
    });
    assert.equal(dupEmail.status, 409);

    const r2 = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Bob Mercer',
        username: 'bob_m',
        email: 'bob@syntecx.dev',
        password: 'Password123!',
        confirmPassword: 'Password123!',
      },
    });
    assert.equal(r2.status, 201);
    bobToken = r2.data.token;
    bobId = r2.data.user.id;

    const r3 = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Charlie Fox',
        username: 'charlie_f',
        email: 'charlie@syntecx.dev',
        password: 'Password123!',
        confirmPassword: 'Password123!',
      },
    });
    assert.equal(r3.status, 201);
    charlieToken = r3.data.token;
  });

  test('2. Authenticates via email or username and protects private endpoints', async () => {
    const unauth = await apiRequest('/api/conversations');
    assert.equal(unauth.status, 401);

    const badLogin = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'alice_v', password: 'WrongPassword!' },
    });
    assert.equal(badLogin.status, 401);

    const goodLogin = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'alice_v', password: 'Password123!' },
    });
    assert.equal(goodLogin.status, 200);
    assert.ok(goodLogin.data.token);
  });

  test('3. Enforces private conversation authorization and delivers real-time Socket.io messages', async () => {
    const convRes = await apiRequest('/api/conversations', {
      method: 'POST',
      token: aliceToken,
      body: { participantId: bobId },
    });
    assert.equal(convRes.status, 200);
    privateConvId = convRes.data.conversation.id;

    // Unauthorized user cannot read Alice & Bob's messages
    const forbidden = await apiRequest(`/api/conversations/${privateConvId}/messages`, {
      token: charlieToken,
    });
    assert.equal(forbidden.status, 403);

    const aliceSocket = await connectTestSocket(aliceToken);
    const bobSocket = await connectTestSocket(bobToken);

    try {
      await new Promise<void>((resolve) => {
        bobSocket.emit('join_conversation', { conversationId: privateConvId }, (ack: any) => {
          assert.equal(ack.ok, true);
          resolve();
        });
      });

      const receivedPromise = new Promise<any>((resolve) => {
        bobSocket.once('receive_message', (payload) => resolve(payload.message));
      });

      await new Promise<void>((resolve) => {
        aliceSocket.emit(
          'send_message',
          {
            conversationId: privateConvId,
            content: 'Hello Bob over Socket.io!',
            clientTempId: 'tmp-1',
          },
          (ack: any) => {
            assert.equal(ack.ok, true);
            resolve();
          }
        );
      });

      const deliveredMsg = await receivedPromise;
      assert.equal(deliveredMsg.content, 'Hello Bob over Socket.io!');
      assert.equal(deliveredMsg.sender.id, aliceId);

      // Verify persistence in database
      const history = await apiRequest(`/api/conversations/${privateConvId}/messages`, {
        token: bobToken,
      });
      assert.equal(history.status, 200);
      assert.equal(history.data.messages.length, 1);

      // Verify read receipt update
      const readPromise = new Promise<any>((resolve) => {
        aliceSocket.once('message_read', (payload) => resolve(payload));
      });
      bobSocket.emit('message_read', { conversationId: privateConvId });
      const readEvent = await readPromise;
      assert.equal(readEvent.readerId, bobId);
      assert.ok(readEvent.messageIds.includes(deliveredMsg.id));

      // Edit and delete message
      const editRes = await apiRequest(`/api/messages/${deliveredMsg.id}`, {
        method: 'PUT',
        token: aliceToken,
        body: { content: 'Updated message content' },
      });
      assert.equal(editRes.status, 200);
      assert.equal(editRes.data.message.content, 'Updated message content');

      const delRes = await apiRequest(`/api/messages/${deliveredMsg.id}`, {
        method: 'DELETE',
        token: aliceToken,
      });
      assert.equal(delRes.status, 200);
      assert.ok(delRes.data.message.deletedAt);
    } finally {
      aliceSocket.disconnect();
      bobSocket.disconnect();
    }
  });

  test('4. Enforces group admin RBAC and manages group membership', async () => {
    const grpRes = await apiRequest('/api/groups', {
      method: 'POST',
      token: aliceToken,
      body: {
        name: 'Core Engineering',
        description: 'Architecture group',
        memberIds: [bobId],
      },
    });
    assert.equal(grpRes.status, 201);
    groupId = grpRes.data.group.id;

    // Non-admin Bob cannot rename the group
    const forbiddenUpdate = await apiRequest(`/api/groups/${groupId}`, {
      method: 'PUT',
      token: bobToken,
      body: { name: 'Hacked Name' },
    });
    assert.equal(forbiddenUpdate.status, 403);

    // Admin Alice can rename the group
    const adminUpdate = await apiRequest(`/api/groups/${groupId}`, {
      method: 'PUT',
      token: aliceToken,
      body: { name: 'Platform Engineering' },
    });
    assert.equal(adminUpdate.status, 200);
    assert.equal(adminUpdate.data.group.name, 'Platform Engineering');

    // Bob can leave the group
    const leaveRes = await apiRequest(`/api/groups/${groupId}/members/${bobId}`, {
      method: 'DELETE',
      token: bobToken,
    });
    assert.equal(leaveRes.status, 200);
    assert.equal(leaveRes.data.left, true);
  });

  test('5. Restricts chat room messaging until joined and supports notifications', async () => {
    const roomsRes = await apiRequest('/api/rooms', { token: charlieToken });
    assert.equal(roomsRes.status, 200);
    assert.ok(roomsRes.data.rooms.length >= 3);

    const lobby = roomsRes.data.rooms[0];

    // Sending before joining fails with 403
    const beforeJoin = await apiRequest('/api/messages', {
      method: 'POST',
      token: charlieToken,
      body: {
        conversationId: lobby.conversationId,
        content: 'Can I post before joining?',
      },
    });
    assert.equal(beforeJoin.status, 403);

    // Join room then send
    const joinRes = await apiRequest(`/api/rooms/${lobby.id}/join`, {
      method: 'POST',
      token: charlieToken,
    });
    assert.equal(joinRes.status, 200);
    assert.equal(joinRes.data.room.isMember, true);

    const afterJoin = await apiRequest('/api/messages', {
      method: 'POST',
      token: charlieToken,
      body: {
        conversationId: lobby.conversationId,
        content: 'Hello room after joining!',
      },
    });
    assert.equal(afterJoin.status, 201);

    // Notifications created for Bob from earlier message
    const notifRes = await apiRequest('/api/notifications', { token: bobToken });
    assert.equal(notifRes.status, 200);
    assert.ok(notifRes.data.notifications.length >= 1);
  });
});
