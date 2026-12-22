import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ConfigModule } from "@nestjs/config";
import { ThrottlerModule, ThrottlerGuard } from "@nestjs/throttler";
import { AuthModule } from "./modules/auth/auth.module";
import { UsersModule } from "./modules/users/users.module";
import { PrismaModule } from "./prisma/prisma.module";
import { CatalogController } from "./catalog.controller";
import { OperationsController } from "./operations.controller";
import { SiteController } from "./site.controller";
import { HealthController } from "./health.controller";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60000, // 1 minute
        limit: 600, // Proxy traffic from the three Vercel portals can share backend egress IPs; sensitive routes override this limit.
      },
    ]),
    PrismaModule,
    AuthModule,
    UsersModule,
  ],
  controllers: [CatalogController, OperationsController, SiteController, HealthController],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
