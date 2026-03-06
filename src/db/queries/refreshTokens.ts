import { db } from "../index.js";
import { refreshTokens } from "../schema.js";
import { users } from "../schema.js";

export async function createRefreshToken(data: {
  token: string;
  userId: string;
  expiresAt: Date;
}) {
  const [result] = await db
    .insert(refreshTokens)
    .values({
      token: data.token,
      userId: data.userId,
      expiresAt: data.expiresAt,
    })
    .returning();

  return result;
}import { eq } from "drizzle-orm";

export async function getUserFromRefreshToken(token: string) {
  const now = new Date();

  const [result] = await db
    .select({
      id: users.id,
    })
    .from(refreshTokens)
    .innerJoin(users, eq(refreshTokens.userId, users.id))
    .where(eq(refreshTokens.token, token));

  if (!result) {
    return null;
  }

  return result;
}
export async function revokeRefreshToken(token: string, now: Date) {
  const [result] = await db
    .update(refreshTokens)
    .set({
      revokedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(refreshTokens.token, token))
    .returning();

  return result;
}