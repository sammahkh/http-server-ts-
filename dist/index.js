import express from "express";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { eq } from "drizzle-orm";
import { hashPassword } from "./auth.js";
import { config } from "./config.js";
import { db } from "./db/index.js";
import { chirps, refreshTokens, users } from "./db/schema.js";
import { createUser } from "./db/queries/users.js";
import { createRefreshToken, revokeRefreshToken } from "./db/queries/refreshTokens.js";
import { makeRefreshToken } from "./auth.js";
import { upgradeUserToChirpyRed } from "./db/queries/users.js";
import { chirps as chirpsTable } from "./db/schema.js";
import { createChirp, getChirpById, } from "./db/queries/chirps.js";
import { deleteAllUsers, } from "./db/queries/users.js";
import { getAPIKey } from "./auth.js";
import { BadRequestError, UnauthorizedError, ForbiddenError, NotFoundError, } from "./errors.js";
import { checkPasswordHash, makeJWT, getBearerToken, validateJWT, } from "./auth.js";
const migrationClient = postgres(config.db.url, { max: 1 });
await migrate(drizzle(migrationClient), config.db.migrationConfig);
const app = express();
const PORT = 8080;
app.use(express.json());
const profaneWords = ["kerfuffle", "sharbert", "fornax"];
const middlewareLogResponses = (req, res, next) => {
    res.on("finish", () => {
        if (res.statusCode !== 200) {
            console.log(`[NON-OK] ${req.method} ${req.url} - Status: ${res.statusCode}`);
        }
    });
    next();
};
app.use(middlewareLogResponses);
export function middlewareMetricsInc(req, res, next) {
    config.fileserverHits += 1;
    next();
}
app.use("/app", middlewareMetricsInc, express.static("./src/app"));
/*
LOGIN
*/
app.post("/api/users", async (req, res, next) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) {
            throw new BadRequestError("Email and password required");
        }
        const hashedPassword = await hashPassword(password);
        const user = await createUser({
            email: email,
            hashedPassword: hashedPassword,
        });
        res.status(201).json({
            id: user.id,
            email: user.email,
            isChirpyRed: user.isChirpyRed,
            createdAt: user.createdAt,
            updatedAt: user.updatedAt,
        });
    }
    catch (err) {
        next(err);
    }
});
app.post("/api/login", async (req, res) => {
    const { email, password } = req.body;
    try {
        const [user] = await db
            .select()
            .from(users)
            .where(eq(users.email, email));
        if (!user) {
            return res.status(401).json({
                error: "incorrect email or password",
            });
        }
        const valid = await checkPasswordHash(password, user.hashedPassword);
        if (!valid) {
            return res.status(401).json({
                error: "incorrect email or password",
            });
        }
        const accessToken = makeJWT(user.id, 3600, config.api.jwtSecret);
        const refreshToken = await makeRefreshToken();
        const expires = new Date();
        expires.setDate(expires.getDate() + 60);
        await createRefreshToken({
            token: refreshToken,
            userId: user.id,
            expiresAt: expires,
        });
        res.status(200).json({
            id: user.id,
            email: user.email,
            isChirpyRed: user.isChirpyRed,
            createdAt: user.createdAt,
            updatedAt: user.updatedAt,
            token: accessToken,
            refreshToken: refreshToken,
        });
    }
    catch {
        res.status(401).json({
            error: "incorrect email or password",
        });
    }
});
/*
ADMIN METRICS
*/
app.get("/admin/metrics", (req, res) => {
    res.set("Content-Type", "text/html; charset=utf-8");
    res.send(`
<html>
  <body>
    <h1>Welcome, Chirpy Admin</h1>
    <p>Chirpy has been visited ${config.fileserverHits} times!</p>
  </body>
</html>
`);
});
/*
RESET DATABASE
*/
app.post("/admin/reset", async (req, res, next) => {
    try {
        if (config.api.platform !== "dev") {
            throw new ForbiddenError("Forbidden");
        }
        await deleteAllUsers();
        config.fileserverHits = 0;
        res.status(200).send("Reset successful");
    }
    catch (err) {
        next(err);
    }
});
/*
GET SINGLE CHIRP
*/
app.get("/api/chirps", async (req, res, next) => {
    try {
        let authorId = "";
        const authorIdQuery = req.query.authorId;
        if (typeof authorIdQuery === "string") {
            authorId = authorIdQuery;
        }
        let sort = "asc";
        const sortQuery = req.query.sort;
        if (sortQuery === "desc") {
            sort = "desc";
        }
        let chirps;
        if (authorId) {
            chirps = await db
                .select()
                .from(chirpsTable)
                .where(eq(chirpsTable.userId, authorId));
        }
        else {
            chirps = await db
                .select()
                .from(chirpsTable);
        }
        chirps.sort((a, b) => {
            if (sort === "asc") {
                return a.createdAt.getTime() - b.createdAt.getTime();
            }
            else {
                return b.createdAt.getTime() - a.createdAt.getTime();
            }
        });
        res.status(200).json(chirps.map((chirp) => ({
            id: chirp.id,
            createdAt: chirp.createdAt,
            updatedAt: chirp.updatedAt,
            body: chirp.body,
            userId: chirp.userId,
        })));
    }
    catch (err) {
        next(err);
    }
});
/*
CREATE CHIRP (AUTHENTICATED)
*/
app.post("/api/chirps", async (req, res) => {
    try {
        const token = getBearerToken(req);
        const userId = validateJWT(token, config.api.jwtSecret);
        const { body } = req.body;
        if (!body) {
            throw new BadRequestError("missing chirp body");
        }
        const chirp = await createChirp({
            body: body,
            userId: userId,
        });
        res.status(201).json({
            id: chirp.id,
            createdAt: chirp.createdAt,
            updatedAt: chirp.updatedAt,
            body: chirp.body,
            userId: chirp.userId,
        });
    }
    catch (err) {
        res.status(401).json({
            error: "invalid token",
        });
    }
});
app.delete("/api/chirps/:chirpId", async (req, res) => {
    try {
        const token = getBearerToken(req);
        const userId = validateJWT(token, config.api.jwtSecret);
        const { chirpId } = req.params;
        const chirp = await getChirpById(chirpId);
        if (!chirp) {
            return res.status(404).json({ error: "Chirp not found" });
        }
        if (chirp.userId !== userId) {
            return res.status(403).json({ error: "Forbidden" });
        }
        await db.delete(chirps).where(eq(chirps.id, chirpId));
        res.status(204).send();
    }
    catch (err) {
        res.status(401).json({ error: "invalid token" });
    }
});
app.post("/api/refresh", async (req, res) => {
    try {
        const token = getBearerToken(req);
        const refreshTokenRecord = await db
            .select()
            .from(refreshTokens)
            .where(eq(refreshTokens.token, token))
            .limit(1);
        if (!refreshTokenRecord.length ||
            refreshTokenRecord[0].revokedAt !== null ||
            refreshTokenRecord[0].expiresAt < new Date()) {
            return res.status(401).json({ error: "invalid refresh token" });
        }
        const user = await getUserById(refreshTokenRecord[0].userId);
        const accessToken = makeJWT(user.id, 3600, config.api.jwtSecret);
        res.status(200).json({ token: accessToken });
    }
    catch (err) {
        res.status(401).json({ error: "invalid refresh token" });
    }
});
app.post("/api/revoke", async (req, res) => {
    try {
        const token = getBearerToken(req);
        const now = new Date();
        await revokeRefreshToken(token, now);
        res.status(204).send();
    }
    catch {
        res.status(401).json({ error: "invalid refresh token" });
    }
});
app.put("/api/users", async (req, res) => {
    try {
        const token = getBearerToken(req);
        if (!token) {
            return res.status(401).json({ error: "missing or malformed token" });
        }
        const userId = validateJWT(token, config.api.jwtSecret);
        const { email, password } = req.body;
        if (!email || !password) {
            return res.status(400).json({ error: "email and password required" });
        }
        const hashedPassword = await hashPassword(password);
        const [updatedUser] = await db
            .update(users)
            .set({
            email: email,
            hashedPassword: hashedPassword,
            updatedAt: new Date(),
        })
            .where(eq(users.id, userId))
            .returning();
        res.status(200).json({
            id: updatedUser.id,
            email: updatedUser.email,
            createdAt: updatedUser.createdAt,
            updatedAt: updatedUser.updatedAt,
        });
    }
    catch (err) {
        res.status(401).json({ error: "invalid token" });
    }
});
app.post("/api/polka/webhooks", async (req, res) => {
    try {
        const apiKey = getAPIKey(req);
        if (apiKey !== config.api.polkaKey) {
            return res.status(401).json({
                error: "unauthorized",
            });
        }
        const { event, data } = req.body;
        if (event !== "user.upgraded") {
            return res.status(204).send();
        }
        const user = await upgradeUserToChirpyRed(data.userId);
        if (!user) {
            return res.status(404).json({
                error: "User not found",
            });
        }
        return res.status(204).send();
    }
    catch {
        return res.status(401).json({
            error: "unauthorized",
        });
    }
});
/*
ERROR HANDLER
*/
function errorHandler(err, req, res, next) {
    console.log("Error:", err);
    if (err instanceof BadRequestError) {
        return res.status(400).json({ error: err.message });
    }
    if (err instanceof UnauthorizedError) {
        return res.status(401).json({ error: err.message });
    }
    if (err instanceof ForbiddenError) {
        return res.status(403).json({ error: err.message });
    }
    if (err instanceof NotFoundError) {
        return res.status(404).json({ error: err.message });
    }
    return res.status(500).json({
        error: "Internal Server Error",
    });
}
app.use(errorHandler);
app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});
async function getUserById(user_id) {
    const [user] = await db
        .select()
        .from(users)
        .where(eq(users.id, user_id));
    if (!user)
        throw new Error("User not found");
    return user;
}
