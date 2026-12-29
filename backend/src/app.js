import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import rateLimit from "express-rate-limit";

import { env } from "./config/env.js";
import { connectDB } from "./config/db.js";
import { logger } from "./config/logger.js";
import { errorHandler, notFound } from "./middlewares/error.middleware.js";

// ─── Route Imports ────────────────────────────────
import authRoutes from "./routes/auth.routes.js";
import projectRoutes from "./routes/project.routes.js";
import reviewRoutes from "./routes/review.routes.js";
import sseRoutes from "./routes/sse.routes.js";
import paymentRoutes from "./routes/payment.routes.js";
import { razorpayWebhook } from "./controllers/payment.controller.js";

const app = express();

// Trust Vercel / reverse proxy headers for express-rate-limit
app.set("trust proxy", 1);

// ─── Global Middleware ────────────────────────────
app.use(helmet());

const allowedOrigins = env.CLIENT_URL.split(",")
  .map((o) => o.trim().replace(/\/+$/, ""))
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      const normalized = origin.replace(/\/+$/, "");
      if (allowedOrigins.includes(normalized)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  })
);

// Ensure MongoDB connection is ready in serverless environments (skip health check)
app.use("/api/v1", async (req, _res, next) => {
  if (req.path === "/health") return next();
  try {
    await connectDB();
    next();
  } catch (err) {
    next(err);
  }
});

// Razorpay webhook endpoint
app.post("/api/v1/payments/webhook", express.json(), razorpayWebhook);


app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));

// HTTP request logging via Morgan → piped into Winston
app.use(
  morgan("combined", {
    stream: { write: (msg) => logger.http(msg.trim()) },
  })
);

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many requests, please try again later." },
});
app.use("/api", limiter);

// Root & health check (no DB required)
app.get("/", (_req, res) => {
  res.status(200).json({ success: true, message: "RepoLens AI API is running" });
});

app.get("/api/v1/health", (_req, res) => {
  res.status(200).json({ success: true, message: "API is running" });
});

// ─── API Routes ───────────────────────────────────
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/projects", projectRoutes);
app.use("/api/v1/reviews", reviewRoutes);
app.use("/api/v1/sse", sseRoutes);
app.use("/api/v1/payments", paymentRoutes);

// ─── Error Handling ───────────────────────────────
app.use(notFound);
app.use(errorHandler);

export default app;
