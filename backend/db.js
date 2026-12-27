import "dotenv/config";
import { MongoClient } from "mongodb";
export const client = new MongoClient(process.env.MONGODB_URI);
export const db = client.db(process.env.DB_NAME || "orbit");
export const users = db.collection("users");
export const posts = db.collection("posts");
export async function connect() {
  await client.connect();
  await Promise.all([
    users.createIndex({ email: 1 }, { unique: true }),
    users.createIndex({ handle: 1 }, { unique: true }),
    posts.createIndex({ likeCount: -1, _id: -1 }),
    posts.createIndex({ commentCount: -1, _id: -1 }),
    posts.createIndex({ author: 1, _id: -1 }),
    posts.createIndex({ likes: 1, _id: -1 }),
  ]);
}
