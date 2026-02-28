import { type Patch, type InsertPatch, patches } from "@shared/schema";
import { db } from "./db";
import { eq, desc } from "drizzle-orm";

export interface IStorage {
  getPatches(): Promise<Patch[]>;
  getPatch(id: string): Promise<Patch | undefined>;
  createPatch(patch: InsertPatch): Promise<Patch>;
  deletePatch(id: string): Promise<void>;
}

export class DatabaseStorage implements IStorage {
  async getPatches(): Promise<Patch[]> {
    return db.select().from(patches).orderBy(desc(patches.createdAt));
  }

  async getPatch(id: string): Promise<Patch | undefined> {
    const [patch] = await db.select().from(patches).where(eq(patches.id, id));
    return patch;
  }

  async createPatch(insertPatch: InsertPatch): Promise<Patch> {
    const [patch] = await db.insert(patches).values(insertPatch).returning();
    return patch;
  }

  async deletePatch(id: string): Promise<void> {
    await db.delete(patches).where(eq(patches.id, id));
  }
}

export const storage = new DatabaseStorage();