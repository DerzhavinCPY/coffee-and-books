import { HttpError } from './http.mjs';

export function unavailableStorageError() {
  return new HttpError(503, 'DATABASE_UNAVAILABLE', 'Сохранение временно недоступно: база данных не подключена.');
}

export async function createStorage({ mongoUri, databaseName, timeoutMs = 2000 } = {}) {
  let state = mongoUri && databaseName ? 'unavailable' : 'not_configured';
  let client;
  let database;
  if (state !== 'not_configured') {
    try {
      const { MongoClient } = await import('mongodb');
      client = new MongoClient(mongoUri, {
        serverSelectionTimeoutMS: timeoutMs,
        connectTimeoutMS: timeoutMs,
        socketTimeoutMS: timeoutMs,
        maxPoolSize: 5,
      });
      await client.connect();
      database = client.db(databaseName);
      await database.command({ ping: 1 });
      state = 'ready';
    } catch {
      await client?.close().catch(() => {});
      client = undefined;
      database = undefined;
      state = 'unavailable';
    }
  }

  async function operation(callback) {
    if (!database || state !== 'ready') throw unavailableStorageError();
    try { return await callback(database); }
    catch {
      state = 'unavailable';
      throw unavailableStorageError();
    }
  }

  return {
    get state() { return state; },
    async check() {
      if (!client || !database) return state;
      try {
        await database.command({ ping: 1 });
        state = 'ready';
      } catch {
        state = 'unavailable';
      }
      return state;
    },
    async insert(collection, document) {
      return operation(async db => {
        const result = await db.collection(collection).insertOne(document);
        if (!result.acknowledged) throw unavailableStorageError();
        return result.insertedId.toString();
      });
    },
    async readReviews() {
      return operation(db => db.collection('reviews')
        .find({}, { projection: { name: 1, text: 1, createdAt: 1 } })
        .sort({ createdAt: -1 }).limit(100).toArray());
    },
    async close() {
      await client?.close();
      database = undefined;
      if (state === 'ready') state = 'unavailable';
    },
  };
}
