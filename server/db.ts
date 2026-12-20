import { MongoClient, type Collection, type Db } from 'mongodb';
import { SEED_CATEGORIES, SEED_TRICKS } from '../src/data/seedData';
import type {
  AppSettings,
  Category,
  Transaction,
  Trick,
  UserFeedback,
  UserProgress,
} from '../src/types';
import type { UserDoc } from './auth';

export interface AppSettingsDoc extends AppSettings {
  id: string;
}

export interface TransactionDoc extends Transaction {
  checkout_id?: string | null;
  paid_at?: string | null;
}

export interface MongoCollections {
  users: Collection<UserDoc>;
  categories: Collection<Category>;
  tricks: Collection<Trick>;
  userProgress: Collection<UserProgress>;
  transactions: Collection<TransactionDoc>;
  userFeedback: Collection<UserFeedback>;
  appSettings: Collection<AppSettingsDoc>;
}

const globalMongo = globalThis as typeof globalThis & {
  __mtMongoClientPromise?: Promise<MongoClient>;
  __mtMongoInitialized?: Promise<void>;
};

export function getMongoUri(): string {
  return (process.env['MONGODB_URI'] || '').trim();
}

export function isMongoConfigured(): boolean {
  const uri = getMongoUri();
  return uri.startsWith('mongodb://') || uri.startsWith('mongodb+srv://');
}

export function getMongoDbName(): string {
  const configured = (process.env['MONGODB_DB_NAME'] || '').trim();
  if (configured) return configured;

  const uri = getMongoUri();
  try {
    const parsed = new URL(uri.replace(/^mongodb\+srv:\/\//, 'https://').replace(/^mongodb:\/\//, 'http://'));
    const pathDb = parsed.pathname.replace(/^\/+/, '').split('/')[0];
    if (pathDb) return decodeURIComponent(pathDb);
  } catch {
    // Fall back to default db name
  }
  return 'mathtricks';
}

async function getClient(): Promise<MongoClient> {
  if (!isMongoConfigured()) {
    throw new Error('MONGODB_URI is not configured.');
  }

  if (!globalMongo.__mtMongoClientPromise) {
    const client = new MongoClient(getMongoUri(), {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 8000,
    });
    globalMongo.__mtMongoClientPromise = client.connect().catch((err) => {
      globalMongo.__mtMongoClientPromise = undefined;
      throw err;
    });
  }

  return globalMongo.__mtMongoClientPromise;
}

export async function getDb(): Promise<Db> {
  const client = await getClient();
  const db = client.db(getMongoDbName());

  if (!globalMongo.__mtMongoInitialized) {
    globalMongo.__mtMongoInitialized = ensureIndexesAndSeed(db).catch((err) => {
      globalMongo.__mtMongoInitialized = undefined;
      throw err;
    });
  }
  await globalMongo.__mtMongoInitialized;

  return db;
}

export async function getCollections(): Promise<MongoCollections> {
  const db = await getDb();
  return {
    users: db.collection<UserDoc>('users'),
    categories: db.collection<Category>('categories'),
    tricks: db.collection<Trick>('tricks'),
    userProgress: db.collection<UserProgress>('user_progress'),
    transactions: db.collection<TransactionDoc>('transactions'),
    userFeedback: db.collection<UserFeedback>('user_feedback'),
    appSettings: db.collection<AppSettingsDoc>('app_settings'),
  };
}

async function ensureIndexesAndSeed(db: Db): Promise<void> {
  const users = db.collection<UserDoc>('users');
  const categories = db.collection<Category>('categories');
  const tricks = db.collection<Trick>('tricks');
  const userProgress = db.collection<UserProgress>('user_progress');
  const transactions = db.collection<TransactionDoc>('transactions');
  const userFeedback = db.collection<UserFeedback>('user_feedback');
  const appSettings = db.collection<AppSettingsDoc>('app_settings');

  await Promise.all([
    users.createIndex({ id: 1 }, { unique: true }),
    users.createIndex({ email: 1 }, { unique: true }),
    categories.createIndex({ id: 1 }, { unique: true }),
    categories.createIndex({ slug: 1 }, { unique: true }),
    tricks.createIndex({ id: 1 }, { unique: true }),
    tricks.createIndex({ category_id: 1, sort_order: 1 }),
    userProgress.createIndex({ user_id: 1, trick_id: 1 }, { unique: true }),
    transactions.createIndex({ order_id: 1 }, { unique: true }),
    transactions.createIndex({ user_id: 1, created_at: -1 }),
    userFeedback.createIndex({ created_at: -1 }),
    appSettings.createIndex({ id: 1 }, { unique: true }),
  ]);

  // Idempotent initial catalog seed (only runs when categories collection is completely empty)
  const existingCategories = await categories.countDocuments();
  if (existingCategories === 0) {
    await categories.insertMany(SEED_CATEGORIES, { ordered: false }).catch(() => {});
  }

  const existingTricks = await tricks.countDocuments();
  if (existingTricks === 0) {
    await tricks.insertMany(SEED_TRICKS, { ordered: false }).catch(() => {});
  }

  const existingSettings = await appSettings.findOne({ id: 'default' });
  if (!existingSettings) {
    const lifetimePrice = Number(process.env['VITE_LIFETIME_PRICE']) || 9;
    const originalPrice = Number(process.env['VITE_ORIGINAL_PRICE']) || 29;
    await appSettings
      .updateOne(
        { id: 'default' },
        {
          $setOnInsert: {
            id: 'default',
            original_price: originalPrice,
            sale_price: lifetimePrice,
            discount_enabled: lifetimePrice < originalPrice,
            discount_end_at: null,
            discount_label: 'Special Offer',
            updated_at: new Date().toISOString(),
          },
        },
        { upsert: true }
      )
      .catch(() => {});
  }
}
