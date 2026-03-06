import dotenv from "dotenv";
dotenv.config();
const dbURL = process.env.DB_URL;
const platform = process.env.PLATFORM;
const jwtSecret = process.env.JWT_SECRET;
if (!dbURL) {
    throw new Error("DB_URL is not set");
}
if (!platform) {
    throw new Error("PLATFORM is not set");
}
if (!jwtSecret) {
    throw new Error("JWT_SECRET is not set");
}
export const config = {
    api: {
        platform: process.env.PLATFORM ?? "dev",
        jwtSecret: process.env.JWT_SECRET ?? "secret",
        polkaKey: process.env.POLKA_KEY ?? "",
    },
    db: {
        url: process.env.DB_URL ?? "",
        migrationConfig: {
            migrationsFolder: "./src/db/migrations",
        },
    },
    fileserverHits: 0,
};
