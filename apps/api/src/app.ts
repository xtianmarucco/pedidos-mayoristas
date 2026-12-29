import express, { type Express } from "express";

/**
 * Builds the Express application without binding a port, so tests can exercise it in-process.
 */
export function createApp(): Express {
  const app = express();

  app.use(express.json());

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  return app;
}
