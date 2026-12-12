import { describe, expect, it } from "vitest";
import { users } from "../drizzle/schema";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

type AuthenticatedUser = NonNullable<TrpcContext["user"]>;

function userContext(role: "user" | "editor" | "admin"): TrpcContext {
  const user: AuthenticatedUser = {
    id: 91,
    openId: `test-${role}`,
    name: "Test user",
    email: "test@example.com",
    loginMethod: "manus",
    role,
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
  };
  return { user, req: { protocol: "https", headers: {} } as TrpcContext["req"], res: {} as TrpcContext["res"] };
}

describe("Medad access controls", () => {
  it("defines the three expected user roles in the database model", () => {
    expect(users.role.enumValues).toEqual(["user", "editor", "admin"]);
  });

  it("rejects non-editor users before any administrative database action", async () => {
    const caller = appRouter.createCaller(userContext("user"));
    await expect(caller.admin.overview()).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("rejects an editor from administrator-only settings changes", async () => {
    const caller = appRouter.createCaller(userContext("editor"));
    await expect(caller.admin.saveSetting({ key: "siteName", value: "اختبار" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
