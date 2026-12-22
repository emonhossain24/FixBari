import { Controller, Get, Header } from "@nestjs/common";
import { SkipThrottle } from "@nestjs/throttler";
import { PrismaService } from "./prisma/prisma.service";

@Controller()
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  // Health probes must remain reachable even when public API traffic is busy.
  // Include a database round-trip so Render does not mark a broken auth service healthy.
  @Get("health")
  @SkipThrottle()
  @Header("Cache-Control", "no-store")
  async health() {
    await this.prisma.$queryRaw`SELECT 1`;
    return {
      status: "healthy",
      service: "auth",
      database: "connected",
      timestamp: new Date().toISOString(),
    };
  }
}
