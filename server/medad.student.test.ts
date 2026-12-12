import { describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

const publicContext: TrpcContext = {
  user: undefined,
  req: { protocol: "https", headers: {} } as TrpcContext["req"],
  res: {} as TrpcContext["res"],
};

describe("student workspace access", () => {
  it("requires an authenticated account for the personal dashboard", async () => {
    const caller = appRouter.createCaller(publicContext);
    await expect(caller.student.dashboard()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("requires an authenticated account before enrollment can be created", async () => {
    const caller = appRouter.createCaller(publicContext);
    await expect(caller.student.enroll({ courseId: 1 })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("requires an authenticated account before progress can be saved", async () => {
    const caller = appRouter.createCaller(publicContext);
    await expect(caller.student.progress({ lessonId: 1, completed: true, secondsWatched: 60 })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
});
