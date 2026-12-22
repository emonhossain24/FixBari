import { AuthService } from "./auth.service";
import { UserRole } from "@local-services/database";

describe("AuthService password-based role access", () => {
  const adminUser = {
    id: "admin-user-id",
    customerNumber: 1,
    email: "emonhossain5081@gmail.com",
    firstName: "Emon",
    lastName: "Hossain",
    role: UserRole.ADMIN,
    isActive: true,
    passwordHash: "not-used-by-this-test",
  };

  it("allows an active Admin to sign in with email and password without an OTP lookup", async () => {
    const prisma = {
      authSession: {
        create: jest.fn().mockResolvedValue({}),
      },
    };
    const usersService = {
      findByEmail: jest.fn(),
    };
    const jwtService = {
      sign: jest.fn()
        .mockReturnValueOnce("access-token")
        .mockReturnValueOnce("refresh-token"),
    };
    const service = new AuthService(
      prisma as never,
      usersService as never,
      jwtService as never
    );
    jest.spyOn(service, "validateUser").mockResolvedValue(adminUser as never);

    const response = await service.login({
      email: adminUser.email,
      password: "ValidPassword123",
    });

    expect(response.user.role).toBe(UserRole.ADMIN);
    expect(response.accessToken).toBe("access-token");
    expect(response.refreshToken).toBe("refresh-token");
    expect(prisma.authSession.create).toHaveBeenCalledTimes(1);
    // The Prisma mock intentionally has no adminMfa delegate: login must not query it.
  });

  it("creates Admin-managed Technician accounts as pending and unavailable", async () => {
    const created = {
      id: "technician-user-id",
      customerNumber: 2,
      email: "tech@example.com",
      firstName: "Tech",
      lastName: "User",
      phone: "+8801712345678",
      role: UserRole.TECHNICIAN,
      isActive: true,
      emailVerified: false,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    };
    const tx = {
      authUser: { create: jest.fn().mockResolvedValue(created) },
      technicianProfile: { create: jest.fn().mockResolvedValue({}) },
    };
    const prisma = {
      $transaction: jest.fn(async (callback: (transaction: typeof tx) => unknown) =>
        callback(tx)
      ),
    };
    const usersService = {
      findByEmail: jest.fn().mockResolvedValue(null),
    };
    const jwtService = { sign: jest.fn() };
    const service = new AuthService(
      prisma as never,
      usersService as never,
      jwtService as never
    );

    const response = await service.createAdminManagedUser({
      email: "tech@example.com",
      password: "ValidPassword123",
      firstName: "Tech",
      lastName: "User",
      phone: "01712345678",
      role: "TECHNICIAN",
      serviceAreas: ["Dhaka"],
      specializations: ["Electrical"],
    });

    expect(response.user.role).toBe(UserRole.TECHNICIAN);
    expect(tx.technicianProfile.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        id: created.id,
        verificationStatus: "PENDING",
        isAvailable: false,
        serviceAreas: ["Dhaka"],
        specializations: ["Electrical"],
      }),
    });
  });
});
