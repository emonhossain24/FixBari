import { HealthController } from "./health.controller";

describe("HealthController", () => {
  it("checks the database before reporting the auth service healthy", async () => {
    const prisma = {
      $queryRaw: jest.fn().mockResolvedValue([{ "?column?": 1 }]),
    };
    const controller = new HealthController(prisma as never);

    const response = await controller.health();

    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    expect(response.status).toBe("healthy");
    expect(response.service).toBe("auth");
    expect(response.database).toBe("connected");
    expect(Number.isNaN(Date.parse(response.timestamp))).toBe(false);
  });

  it("does not report healthy when the database query fails", async () => {
    const prisma = {
      $queryRaw: jest.fn().mockRejectedValue(new Error("database unavailable")),
    };
    const controller = new HealthController(prisma as never);

    await expect(controller.health()).rejects.toThrow("database unavailable");
  });
});
