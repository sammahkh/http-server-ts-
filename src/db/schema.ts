import { pgTable, timestamp, varchar, uuid, boolean } from "drizzle-orm/pg-core";


export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  hashedPassword: text("hashed_password").notNull(),

  isChirpyRed: boolean("is_chirpy_red").notNull().default(false),

  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});
export type NewUser = typeof users.$inferInsert;


import {
  text,
} from "drizzle-orm/pg-core";

export const chirps = pgTable("chirps", {
  id: uuid("id").primaryKey().defaultRandom(),

  createdAt: timestamp("created_at")
    .notNull()
    .defaultNow(),

  updatedAt: timestamp("updated_at")
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),

  body: text("body").notNull(),

  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
});



export const refreshTokens = pgTable("refresh_tokens", {
  token: text("token").primaryKey(),

  createdAt: timestamp("created_at").notNull().defaultNow(),

  updatedAt: timestamp("updated_at").notNull().defaultNow(),

  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),

  expiresAt: timestamp("expires_at").notNull(),

  revokedAt: timestamp("revoked_at"),
});