import { describe, it, expect } from "vitest";
import { makeJWT, validateJWT } from "./auth";
const secret = "supersecret";
describe("JWT", () => {
    it("should create and validate a JWT", () => {
        const token = makeJWT("user123", 60, secret);
        const userID = validateJWT(token, secret);
        expect(userID).toBe("user123");
    });
    it("should reject JWT signed with wrong secret", () => {
        const token = makeJWT("user123", 60, secret);
        expect(() => {
            validateJWT(token, "wrongsecret");
        }).toThrow();
    });
    it("should reject expired JWT", async () => {
        const token = makeJWT("user123", 1, secret);
        await new Promise((r) => setTimeout(r, 2000));
        expect(() => {
            validateJWT(token, secret);
        }).toThrow();
    });
});
