import { db } from "../index.js";
import { users } from "../schema.js";
import { eq } from "drizzle-orm";
export async function createUser(user) {
    const [result] = await db
        .insert(users)
        .values(user)
        .onConflictDoNothing()
        .returning();
    return result;
}
;
export async function deleteAllUsers() {
    await db.delete(users);
}
export async function upgradeUserToChirpyRed(userId) {
    const [user] = await db
        .update(users)
        .set({
        isChirpyRed: true,
        updatedAt: new Date(),
    })
        .where(eq(users.id, userId))
        .returning();
    return user;
}
