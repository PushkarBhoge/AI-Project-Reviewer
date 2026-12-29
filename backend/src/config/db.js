import mongoose from "mongoose";
import { env } from "./env.js";
import { logger } from "./logger.js";

const cached = globalThis.__mongooseCache || (globalThis.__mongooseCache = { conn: null, promise: null });

export const connectDB = async () => {
  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn;
  }

  if (!cached.promise) {
    cached.promise = mongoose
      .connect(env.MONGO_URI)
      .then((conn) => {
        logger.info(`✅ MongoDB connected: ${conn.connection.host}`);
        return conn;
      })
      .catch((error) => {
        cached.promise = null;
        logger.error("❌ MongoDB connection error:", error.message);
        if (process.env.VERCEL) {
          throw error;
        }
        process.exit(1);
      });
  }

  cached.conn = await cached.promise;
  return cached.conn;
};
