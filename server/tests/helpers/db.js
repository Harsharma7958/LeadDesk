import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

let mongod;

export async function startDb() {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri(), { dbName: 'leaddesk_test' });
  await Promise.all(Object.values(mongoose.models).map((m) => m.init())); // build indexes (unique, TTL)
}

export async function clearDb() {
  for (const c of Object.values(mongoose.connection.collections)) await c.deleteMany({});
}

export async function stopDb() {
  await mongoose.disconnect();
  await mongod.stop();
}

export const validLead = (over = {}) => ({
  name: 'Asha Verma',
  email: 'asha@example.com',
  phone: '9876543210',
  company: 'Verma Traders',
  budget: '50k-2l',
  message: 'We would like a website for our shop.',
  ...over,
});
