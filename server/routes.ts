import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertPatchSchema } from "@shared/schema";

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  app.get("/api/patches", async (_req, res) => {
    const patches = await storage.getPatches();
    res.json(patches);
  });

  app.get("/api/patches/:id", async (req, res) => {
    const patch = await storage.getPatch(req.params.id);
    if (!patch) return res.status(404).json({ message: "Patch not found" });
    res.json(patch);
  });

  app.post("/api/patches", async (req, res) => {
    const result = insertPatchSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({ message: "Invalid patch data", errors: result.error.flatten() });
    }
    const patch = await storage.createPatch(result.data);
    res.status(201).json(patch);
  });

  app.delete("/api/patches/:id", async (req, res) => {
    await storage.deletePatch(req.params.id);
    res.status(204).send();
  });

  return httpServer;
}