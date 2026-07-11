import mongoose from "mongoose";

const globalForMongo = globalThis as unknown as {
  mongoosePromise?: Promise<typeof mongoose>;
};

export async function connectDB() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is not configured in .env");
  }

  if (mongoose.connection.readyState >= 1) {
    return mongoose;
  }

  if (!globalForMongo.mongoosePromise) {
    globalForMongo.mongoosePromise = mongoose.connect(uri, {
      dbName: "collab_docs",
      bufferCommands: false,
    });
  }

  await globalForMongo.mongoosePromise;
  return mongoose;
}
