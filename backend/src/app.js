import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import rateLimit from "express-rate-limit";

import router from "./routes.js";
import { config } from "./config.js";

const app = express();

// Security headers
app.use(helmet());

// Request timeout guard
app.use((req, res, next) => {
  res.setTimeout(config.requestTimeoutMs, () => {
    if (!res.headersSent) {
      res.status(504).json({
        message: "Request timed out while waiting for response"
      });
    }
  });
  next();
});

// Strict CORS restricted to configured frontend origin(s)
app.use(
  cors({
    origin: (origin, callback) => {
      const normalizedOrigin = origin ? origin.replace(/\/+$/, "") : "";
      if (!origin || config.clientOrigins.includes(normalizedOrigin)) {
        callback(null, true);
      } else {
        const corsError = new Error("Origin not allowed by CORS");
        corsError.statusCode = 403;
        callback(corsError);
      }
    }
  })
);

// Body parser
app.use(express.json({ limit: "2mb" }));

// Logger
app.use(morgan(config.nodeEnv === "production" ? "combined" : "dev"));

// Root route
app.get("/", (req, res) => {
  res.status(200).json({
    message: "Welcome to QuadGuard Backend",
    status: "Running",
    service: "QuadGuard API",
    healthCheck: "/api/health"
  });
});

// API rate limiter (sized to support 5-second dashboard polling across views)
app.use(
  "/api",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 2000,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Too many API requests, please slow down." }
  })
);

// Disable HTTP caching for live API telemetry
app.use("/api", (req, res, next) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  next();
});

// All API routes
app.use("/api", router);

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    message: "Route not found",
    path: req.originalUrl
  });
});

// Global error handler (never expose AWS credentials or internal stack traces)
app.use((err, req, res, _next) => {
  const errName = err?.name || "Error";
  console.error("Backend Error:", errName, err?.message || "");

  if (err?.statusCode === 403) {
    return res.status(403).json({
      message: "Origin not allowed by CORS"
    });
  }

  if (errName === "ResourceNotFoundException") {
    return res.status(500).json({
      message: "Configured DynamoDB table was not found."
    });
  }

  if (
    errName === "AccessDeniedException" ||
    errName === "UnrecognizedClientException" ||
    errName === "InvalidSignatureException" ||
    errName === "SignatureDoesNotMatch" ||
    errName === "CredentialsProviderError" ||
    errName === "ExpiredTokenException"
  ) {
    return res.status(503).json({
      message: "Cloud telemetry store is unavailable due to AWS authorization or configuration."
    });
  }

  if (errName === "TimeoutError" || errName === "AbortError") {
    return res.status(504).json({
      message: "Cloud telemetry request timed out."
    });
  }

  res.status(err?.statusCode || 500).json({
    message:
      config.nodeEnv === "production"
        ? "Internal server error"
        : err?.message || "Internal server error"
  });
});

export default app;
