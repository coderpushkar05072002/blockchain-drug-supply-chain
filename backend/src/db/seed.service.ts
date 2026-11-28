import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { UserRoleEnum } from '@/types/auth.type';
import { EncryptionUtil } from '@/utils/encryption.util';
import { ENV } from '@/config/env.validation';
import { PrismaService } from '@/db/prisma.service';

@Injectable()
export class SuperAdminSeedService implements OnModuleInit {
  private readonly logger = new Logger(SuperAdminSeedService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionUtil,
  ) {}

  async onModuleInit() {
    if (!ENV.SEED.DATA_SEED) return;

    const email = ENV.SEED.SUPER_ADMIN_EMAIL;
    const password = ENV.SEED.SUPER_ADMIN_PASSWORD;

    if (!email || !password) {
      this.logger.warn(
        'DATA_SEED is enabled but SUPER_ADMIN_EMAIL or SUPER_ADMIN_PASSWORD is missing',
      );
      return;
    }

    const existing = await this.prisma.user.findFirst({
      where: { role: UserRoleEnum.SUPER_ADMIN },
      select: { id: true },
    });

    if (existing) return;

    await this.prisma.user.create({
      data: {
        email,
        name: 'Super Admin',
        password: await this.encryption.hashPassword(password),
        role: UserRoleEnum.SUPER_ADMIN,
        isActive: true,
      },
    });

    this.logger.log(`Seeded super admin ${email}`);
  }
}
