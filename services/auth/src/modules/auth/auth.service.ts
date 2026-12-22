import {
  Injectable,
  UnauthorizedException,
  ConflictException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcryptjs";
import * as crypto from "crypto";
import { verifyGoogleIdToken } from "./verify-google-token";
import { UserRole } from "@local-services/database";
import { PrismaService } from "../../prisma/prisma.service";
import { UsersService } from "../users/users.service";
import { RegisterDto } from "./dto/register.dto";
import { LoginDto } from "./dto/login.dto";
import { AdminCreateUserDto } from "./dto/admin-create-user.dto";
import { getOwnerAdminEmail } from "./owner-config";

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private usersService: UsersService,
    private jwtService: JwtService
  ) {}

  async validateUser(email: string, password: string) {
    const user = await this.usersService.findByEmail(email);
    if (!user) return null;

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) return null;

    return user;
  }

  async register(registerDto: RegisterDto) {
    const normalizedEmail = registerDto.email.trim().toLowerCase();
    if (normalizedEmail === getOwnerAdminEmail()) {
      throw new ConflictException("This email is reserved for administrative onboarding");
    }

    const normalizedPhone = registerDto.phone.startsWith("+880")
      ? registerDto.phone
      : `+88${registerDto.phone}`;
    const existingUser = await this.usersService.findByEmail(normalizedEmail);
    if (existingUser) {
      throw new ConflictException("Email already registered");
    }

    const passwordHash = await bcrypt.hash(registerDto.password, 10);
    const technicianApplication = registerDto.role === "TECHNICIAN";

    // Public signup can create customers and technician applications only.
    // A technician applicant remains a customer until an admin approves the
    // application; public requests can never assign ADMIN or TECHNICIAN roles.
    const user = await this.prisma.$transaction(async tx => {
      const created = await tx.authUser.create({
        data: {
          email: normalizedEmail,
          passwordHash,
          firstName: registerDto.firstName.trim(),
          lastName: registerDto.lastName.trim(),
          phone: normalizedPhone,
          role: UserRole.CUSTOMER,
        },
      });

      if (technicianApplication) {
        await tx.technicianApplication.create({
          data: {
            userId: created.id,
            serviceAreas: (registerDto.serviceAreas ?? []).map(v => v.trim()).filter(Boolean),
            specializations: (registerDto.specializations ?? []).map(v => v.trim()).filter(Boolean),
            experience: registerDto.experience?.trim() || null,
          },
        });
      }
      return created;
    });

    const tokens = await this.generateTokens(user);
    return {
      user: {
        id: user.id,
        customerNumber: user.customerNumber,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        technicianApplicationStatus: technicianApplication ? "PENDING" : undefined,
      },
      ...tokens,
    };
  }

  /**
   * Single-use owner bootstrap. The private setup secret proves deployment
   * authorization; it is not part of normal Admin login. If the reserved owner
   * email already has a customer/technician account, this safely promotes that
   * exact account and replaces its password rather than requiring a duplicate
   * email. Any existing Admin prevents another bootstrap.
   */
  async initializeOwner(dto: {
    email: string; firstName: string; lastName: string;
    password: string; setupSecret: string;
  }) {
    const expectedEmail = getOwnerAdminEmail();
    const expectedSecret = process.env.OWNER_SETUP_SECRET || "";
    if (expectedSecret.length < 32) {
      throw new UnauthorizedException("Owner setup is not enabled");
    }

    const suppliedEmail = dto.email.trim().toLowerCase();
    const expectedHash = crypto.createHash("sha256").update(expectedSecret).digest();
    const actualHash = crypto.createHash("sha256").update(dto.setupSecret).digest();
    if (
      suppliedEmail !== expectedEmail ||
      !crypto.timingSafeEqual(expectedHash, actualHash)
    ) {
      throw new UnauthorizedException("Owner setup authorization failed");
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    try {
      await this.prisma.$transaction(async tx => {
        // Serialize concurrent bootstrap attempts.
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(819244820)::text AS locked`;
        const admins = await tx.authUser.count({ where: { role: UserRole.ADMIN } });
        if (admins !== 0) {
          throw new ConflictException("Owner setup already completed");
        }

        const existing = await tx.authUser.findUnique({
          where: { email: suppliedEmail },
        });

        if (existing) {
          // Revoke prior sessions and remove any non-admin technician records
          // before promoting the reserved owner identity.
          await tx.authSession.deleteMany({ where: { userId: existing.id } });
          await tx.passwordResetToken.deleteMany({ where: { userId: existing.id } });
          await tx.technicianApplication.deleteMany({ where: { userId: existing.id } });
          await tx.technicianProfile.deleteMany({ where: { id: existing.id } });
          await tx.authUser.update({
            where: { id: existing.id },
            data: {
              passwordHash,
              firstName: dto.firstName.trim(),
              lastName: dto.lastName.trim(),
              role: UserRole.ADMIN,
              isActive: true,
              emailVerified: false,
              googleSub: null,
            },
          });
        } else {
          await tx.authUser.create({
            data: {
              email: suppliedEmail,
              passwordHash,
              firstName: dto.firstName.trim(),
              lastName: dto.lastName.trim(),
              role: UserRole.ADMIN,
              isActive: true,
              emailVerified: false,
            },
          });
        }
      });
    } catch (error) {
      if (error instanceof ConflictException) throw error;
      throw new ConflictException("Owner setup could not be completed");
    }

    // Do not issue a privileged session in a setup response; owner must log in.
    return {
      success: true,
      message: "Owner account initialized. Sign in with your email and password.",
    };
  }

  /**
   * Admin-created accounts are limited to CUSTOMER and TECHNICIAN. Admin
   * privileges can only be granted through the one-time owner bootstrap.
   */
  async createAdminManagedUser(dto: AdminCreateUserDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    if (normalizedEmail === getOwnerAdminEmail()) {
      throw new ConflictException("This email is reserved for the owner Admin account");
    }

    const existingUser = await this.usersService.findByEmail(normalizedEmail);
    if (existingUser) throw new ConflictException("Email already registered");

    const normalizedPhone = dto.phone.startsWith("+880")
      ? dto.phone
      : `+88${dto.phone}`;
    const passwordHash = await bcrypt.hash(dto.password, 10);
    const role = dto.role === "TECHNICIAN" ? UserRole.TECHNICIAN : UserRole.CUSTOMER;

    try {
      const user = await this.prisma.$transaction(async tx => {
        const created = await tx.authUser.create({
          data: {
            email: normalizedEmail,
            passwordHash,
            firstName: dto.firstName.trim(),
            lastName: dto.lastName.trim(),
            phone: normalizedPhone,
            role,
          },
        });

        if (role === UserRole.TECHNICIAN) {
          await tx.technicianProfile.create({
            data: {
              id: created.id,
              firstName: created.firstName,
              lastName: created.lastName,
              phone: created.phone,
              serviceAreas: (dto.serviceAreas ?? []).map(v => v.trim()).filter(Boolean),
              specializations: (dto.specializations ?? []).map(v => v.trim()).filter(Boolean),
              verificationStatus: "PENDING",
              isAvailable: false,
            },
          });
        }

        return created;
      });

      return {
        success: true,
        user: {
          id: user.id,
          customerNumber: user.customerNumber,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          phone: user.phone,
          role: user.role,
          isActive: user.isActive,
          emailVerified: user.emailVerified,
          createdAt: user.createdAt,
        },
      };
    } catch (error) {
      if (error instanceof ConflictException) throw error;
      const code = (error as { code?: string })?.code;
      if (code === "P2002") throw new ConflictException("Email already registered");
      throw error;
    }
  }

  async login(loginDto: LoginDto) {
    const user = await this.validateUser(
      loginDto.email.trim().toLowerCase(),
      loginDto.password
    );

    if (!user) throw new UnauthorizedException("Invalid credentials");
    if (!user.isActive) throw new UnauthorizedException("Account is disabled");

    // Admin login is password-only. No email OTP or authenticator challenge is
    // required; role authorization remains enforced by each protected API.
    const technicianApplication = user.role === UserRole.CUSTOMER
      ? await this.prisma.technicianApplication.findUnique({
          where: { userId: user.id },
          select: { status: true },
        })
      : null;

    const tokens = await this.generateTokens(user);
    return {
      user: {
        id: user.id,
        customerNumber: user.customerNumber,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        technicianApplicationStatus: technicianApplication?.status,
      },
      ...tokens,
    };
  }

  /** Google Identity Services ID tokens are verified server-side for audience,
   * issuer and signature. Email alone must not automatically link existing users. */
  async loginWithGoogle(credential: string) {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) throw new UnauthorizedException("Google sign-in is not configured");

    let payload;
    try {
      payload = await verifyGoogleIdToken(credential, clientId);
    } catch {
      throw new UnauthorizedException("Invalid Google credential");
    }

    if (
      !payload?.sub ||
      !payload.email ||
      payload.email_verified !== true ||
      !["accounts.google.com", "https://accounts.google.com"].includes(payload.iss ?? "")
    ) {
      throw new UnauthorizedException("Google account is not verified");
    }

    const email = payload.email.trim().toLowerCase();
    if (email === getOwnerAdminEmail()) {
      throw new UnauthorizedException("The owner Admin account must use email and password sign-in");
    }

    const bySub = await this.prisma.authUser.findUnique({
      where: { googleSub: payload.sub },
    });
    if (bySub && bySub.email !== email) {
      throw new UnauthorizedException("Google account email has changed; contact support");
    }

    let user = bySub;
    if (!user) {
      const byEmail = await this.prisma.authUser.findUnique({ where: { email } });
      if (byEmail) {
        throw new ConflictException(
          "An account with this email exists. Sign in with your password to link an account."
        );
      }

      const names = (payload.name ?? "Customer").trim().split(/\s+/);
      try {
        user = await this.prisma.authUser.create({
          data: {
            email,
            googleSub: payload.sub,
            passwordHash: await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 10),
            firstName: payload.given_name || names[0] || "Customer",
            lastName: payload.family_name || names.slice(1).join(" ") || "Account",
            emailVerified: true,
            avatar: payload.picture || null,
            role: UserRole.CUSTOMER,
          },
        });
      } catch {
        throw new ConflictException("Account already exists; retry sign-in or contact support");
      }
    }

    if (!user.isActive || user.role !== UserRole.CUSTOMER) {
      throw new UnauthorizedException("Google sign-in is available to active customer accounts only");
    }

    return {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        emailVerified: user.emailVerified,
        avatar: user.avatar,
      },
      ...await this.generateTokens(user),
    };
  }

  private async generateTokens(user: { id: string; email: string; role: string }) {
    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
    };

    const accessToken = this.jwtService.sign(
      { ...payload, tokenUse: "access" },
      { expiresIn: "15m" }
    );
    const refreshToken = this.jwtService.sign(
      { ...payload, tokenUse: "refresh", jti: crypto.randomUUID() },
      { expiresIn: "30d" }
    );
    const tokenHash = crypto.createHash("sha256").update(refreshToken).digest("hex");

    await this.prisma.authSession.create({
      data: {
        userId: user.id,
        refreshToken: tokenHash,
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });

    return {
      accessToken,
      refreshToken,
      expiresIn: 15 * 60,
    };
  }

  async refreshToken(refreshToken: string) {
    try {
      const payload = this.jwtService.verify(refreshToken);
      if (payload.tokenUse !== "refresh") {
        throw new UnauthorizedException("Invalid refresh token type");
      }

      const hash = crypto.createHash("sha256").update(refreshToken).digest("hex");
      const session = await this.prisma.authSession.findFirst({
        where: {
          userId: payload.sub,
          refreshToken: hash,
          expiresAt: { gt: new Date() },
        },
      });
      if (!session) throw new UnauthorizedException("Session expired or revoked");

      const user = await this.usersService.findById(payload.sub);
      if (!user || !user.isActive) throw new UnauthorizedException();

      const revoked = await this.prisma.authSession.deleteMany({
        where: { id: session.id, refreshToken: hash },
      });
      if (revoked.count !== 1) {
        throw new UnauthorizedException("Refresh token already used");
      }

      return this.generateTokens(user);
    } catch {
      throw new UnauthorizedException("Invalid refresh token");
    }
  }

  async logout(refreshToken: string) {
    const hash = crypto.createHash("sha256").update(refreshToken).digest("hex");
    await this.prisma.authSession.deleteMany({ where: { refreshToken: hash } });
    return { success: true };
  }

  async forgotPassword(email: string) {
    const user = await this.usersService.findByEmail(email);

    // Always return success to prevent email enumeration.
    if (!user) {
      return { message: "If the email exists, a reset link will be sent." };
    }

    await this.prisma.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    });

    const token = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
    await this.prisma.passwordResetToken.create({
      data: { userId: user.id, token, expiresAt },
    });

    // Never log password reset tokens. A verified delivery integration must
    // be configured before customer-facing reset email delivery is enabled.
    return { message: "If the email exists, a reset link will be sent." };
  }

  async resetPassword(token: string, newPassword: string) {
    const resetToken = await this.prisma.passwordResetToken.findUnique({
      where: { token },
      include: { user: true },
    });

    if (!resetToken) throw new UnauthorizedException("Invalid or expired reset token");
    if (resetToken.usedAt) throw new UnauthorizedException("Reset token has already been used");
    if (resetToken.expiresAt < new Date()) {
      throw new UnauthorizedException("Reset token has expired");
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await this.prisma.$transaction([
      this.prisma.authSession.deleteMany({ where: { userId: resetToken.userId } }),
      this.prisma.authUser.update({
        where: { id: resetToken.userId },
        data: { passwordHash },
      }),
      this.prisma.passwordResetToken.update({
        where: { id: resetToken.id },
        data: { usedAt: new Date() },
      }),
    ]);

    return { message: "Password has been reset successfully" };
  }

  async validateResetToken(token: string) {
    const resetToken = await this.prisma.passwordResetToken.findUnique({
      where: { token },
    });

    if (!resetToken || resetToken.usedAt || resetToken.expiresAt < new Date()) {
      return { valid: false };
    }
    return { valid: true };
  }
}
