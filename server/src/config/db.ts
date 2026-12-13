import mongoose from 'mongoose';
import { env } from './env.ts';

let usingMongo = false;

declare global {
  var __syntecxDbReadyPromise: Promise<{ mode: 'mongodb' | 'local-store' }> | null | undefined;
}

export function isMongoConnected(): boolean {
  return usingMongo && mongoose.connection.readyState === 1;
}

export async function connectDB(): Promise<{ mode: 'mongodb' | 'local-store' }> {
  if (!env.mongodbUri) {
    usingMongo = false;
    console.log(
      '[Database] MONGODB_URI not set — running with persistent server-side JSON store (.data/syntecx-db.json). Set MONGODB_URI to connect MongoDB Atlas.'
    );
    return { mode: 'local-store' };
  }

  if (mongoose.connection.readyState === 1) {
    usingMongo = true;
    return { mode: 'mongodb' };
  }

  try {
    mongoose.set('strictQuery', true);
    const timeoutMs = env.isProduction ? 10000 : 3500;
    await mongoose.connect(env.mongodbUri, {
      serverSelectionTimeoutMS: timeoutMs,
      connectTimeoutMS: timeoutMs,
      maxPoolSize: 10,
    });
    usingMongo = true;
    console.log('[Database] Connected to MongoDB successfully');
    return { mode: 'mongodb' };
  } catch (err) {
    usingMongo = false;
    await mongoose.disconnect().catch(() => {});
    console.warn(
      '[Database] Could not reach MongoDB Atlas (verify Network Access IP whitelist includes 0.0.0.0/0 for cloud hosting). Falling back to local store:',
      err instanceof Error ? err.message : err
    );
    return { mode: 'local-store' };
  }
}

export async function ensureDatabaseReady(): Promise<{ mode: 'mongodb' | 'local-store' }> {
  if (env.mongodbUri && mongoose.connection.readyState !== 1) {
    globalThis.__syntecxDbReadyPromise = null;
  }

  if (!globalThis.__syntecxDbReadyPromise) {
    globalThis.__syntecxDbReadyPromise = (async () => {
      const result = await connectDB();
      const { dataStore } = await import('../services/dataStore.ts');
      await dataStore.ensureDefaultRooms();
      await dataStore.ensureStarterUsers();
      return result;
    })().catch((err) => {
      globalThis.__syntecxDbReadyPromise = null;
      throw err;
    });
  }

  return globalThis.__syntecxDbReadyPromise;
}

export async function disconnectDB(): Promise<void> {
  globalThis.__syntecxDbReadyPromise = null;
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  usingMongo = false;
}
