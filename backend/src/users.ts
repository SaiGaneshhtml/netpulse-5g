import { MongoClient } from 'mongodb';

export interface Preferences {
  site: string;
  minutes: number;
}

export interface User {
  username: string;
  passwordHash: string;
  role: 'user' | 'admin';
  preferences: Preferences;
}

export interface UserStore {
  find(username: string): Promise<User | null>;
  /** Returns false when the username is already taken. */
  create(user: User): Promise<boolean>;
  save(user: User): Promise<void>;
  /** True when the database answers. Used by /api/health. */
  ping?(): Promise<boolean>;
}

export class MemoryUserStore implements UserStore {
  private users = new Map<string, User>();

  async find(username: string) {
    const user = this.users.get(username);
    return user ? structuredClone(user) : null;
  }

  async create(user: User) {
    if (this.users.has(user.username)) return false;
    this.users.set(user.username, structuredClone(user));
    return true;
  }

  async save(user: User) {
    this.users.set(user.username, structuredClone(user));
  }
}

export async function mongoUserStore(url: string): Promise<UserStore & { close(): Promise<void> }> {
  const client = await new MongoClient(url, { serverSelectionTimeoutMS: 5000 }).connect();
  const users = client.db().collection<User>('users');
  await users.createIndex({ username: 1 }, { unique: true });

  return {
    find: username => users.findOne({ username }, { projection: { _id: 0 } }),
    async create(user) {
      try {
        await users.insertOne({ ...user });
        return true;
      } catch (error) {
        if ((error as { code?: number }).code === 11000) return false;
        throw error;
      }
    },
    async save(user) {
      await users.replaceOne({ username: user.username }, user, { upsert: true });
    },
    ping: () => client.db().command({ ping: 1 }).then(() => true, () => false),
    close: () => client.close()
  };
}
