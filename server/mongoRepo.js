/** Puts the password where Atlas leaves "<db_password>" in its connection string. */
export function mongoUri(uri, password) {
  const full = uri.trim().replace('<db_password>', () => encodeURIComponent((password ?? '').trim()));
  if (uri.includes('<db_password>') && !password?.trim()) throw new Error('Set MONGODB_PASSWORD.');
  return full;
}

export function mongoRepo(db) {
  return {
    find: (c, q) => db.collection(c).find(q, { projection: { _id: 0 } }).toArray(),
    insert: async (c, row) => { await db.collection(c).insertOne({ ...row }); },
    update: async (c, q, patch) => (await db.collection(c).updateMany(q, { $set: patch })).matchedCount,
    remove: async (c, q) => { await db.collection(c).deleteMany(q); },
  };
}

export async function prepareIndexes(db) {
  await db.collection('users').createIndex({ id: 1 }, { unique: true });
  await db.collection('users').createIndex({ email: 1 }, { unique: true });
  await db.collection('leaves').createIndex({ id: 1 }, { unique: true });
  await db.collection('leaves').createIndex({ userId: 1 });
  await db.collection('officeHolidays').createIndex({ date: 1 }, { unique: true });
  await db.collection('sessions').createIndex({ id: 1 }, { unique: true });
  await db.collection('sessions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
}
