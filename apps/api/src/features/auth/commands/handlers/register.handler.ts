import { UserRepository } from '@/shared/repositories/user.repository';
import { HashingService } from '@/shared/services/hashing.service';
import { PrismaService } from '@/shared/services/prisma.service';
import { ConflictException } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { RegisterResponse, UserWithPrimaryEmailSchema } from '@repo/contracts';
import { EmailStatus, EmailType } from '@repo/db';
import { RegisterCommand } from '../impl/register.command';
import { UnitOfWorkService } from '@/shared/services/unit-of-work.service';
import { EmailAuthService } from '@/features/auth/services/email-auth.service';

type RegisterData = RegisterResponse['data'];

@CommandHandler(RegisterCommand)
export class RegisterHandler implements ICommandHandler<RegisterCommand> {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly hashingService: HashingService,
    private readonly prisma: PrismaService,
    private readonly unitOfWork: UnitOfWorkService,
    private readonly emailAuthService: EmailAuthService,
  ) {}

  async execute(command: RegisterCommand): Promise<RegisterData> {
    const { payload } = command;
    // Note: Zod transforms already normalize username and email (lowercase, trimmed)
    const { username, email, password, firstName, lastName, birthDate, gender } = payload;

    // Check for existing email and username in parallel
    const [existingEmail, existingUsername] = await Promise.all([
      this.userRepository.getByEmail(email),
      this.userRepository.getByUsername(username),
    ]);

    // Check email first (prioritized if both exist)
    if (existingEmail) {
      throw new ConflictException('Email already exists');
    }

    if (existingUsername) {
      throw new ConflictException('Username already exists');
    }

    const hashedPassword = await this.hashingService.hash(password);
    // Use birthDate as-is (already in YYYY-MM-DD format from Zod validation)
    const isoFormattedBirthDate = birthDate;

    // Use transaction to ensure atomicity - if email creation fails, user is rolled back
    const user = await this.unitOfWork
      .runInTransaction(() =>
        this.prisma.client.user.create({
          data: {
            username,
            password: hashedPassword,
            firstName,
            lastName,
            birthDate: isoFormattedBirthDate,
            gender,
            emailAddresses: {
              create: {
                email,
                status: EmailStatus.created,
                type: EmailType.primary,
              },
            },
          },
          include: {
            emailAddresses: true,
          },
        }),
      )
      .catch((error: unknown) => {
        if (error instanceof Error && 'code' in error && error.code === 'P2002') {
          const meta = (error as { meta?: { target?: unknown; driverAdapterError?: unknown } })
            .meta;
          const fields =
            meta?.target ??
            (
              meta?.driverAdapterError as
                | { cause?: { constraint?: { fields?: unknown } } }
                | undefined
            )?.cause?.constraint?.fields;

          if (Array.isArray(fields) && fields.length === 1) {
            if (fields[0] === 'email') throw new ConflictException('Email already exists');
            if (fields[0] === 'username') throw new ConflictException('Username already exists');
          }
        }
        throw error;
      });

    const sanitizedUser = UserWithPrimaryEmailSchema.parse(user);
    const primaryEmailObject = sanitizedUser.emailAddresses[0];

    const isEmailSent = await this.emailAuthService.beginOtpVerificationViaEmail(
      primaryEmailObject,
      'emailVerification',
    );

    return {
      user: sanitizedUser,
      isEmailSent,
    };
  }
}
