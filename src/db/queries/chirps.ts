import { db } from "../index.js";
import { chirps } from "../schema.js";
import { eq } from "drizzle-orm";

export type NewChirp = typeof chirps.$inferInsert;

export async function createChirp(chirp: NewChirp) {
  const [result] = await db
    .insert(chirps)
    .values(chirp)
    .returning();

  return result;
}
import { asc } from "drizzle-orm";

export async function getAllChirps() {
  const result = await db
    .select()
    .from(chirps)
    .orderBy(asc(chirps.createdAt));

  return result;
}

export async function getChirpById(id: string) {
  const [result] = await db
    .select()
    .from(chirps)
    .where(eq(chirps.id, id));

  return result;
}