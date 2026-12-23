import { RecoverPasswordResponse } from '@repo/contracts';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { RecoverPasswordCommand } from '@/features/auth/commands/impl/recover-password.command';
import { OtpCodeService } from '@/features/auth/services/otp-code.service';
import { UserRepository } from '@/shared/repositories/user.repository';
import { EmailAddressRepository } from '@/shared/repositories/email-address.repository';
import { BadRequestException, InternalServerErrorException } from '@nestjs/common';
import { SessionRepository } from '@/shared/repositories/session.repository';
import { RefreshTokenRepository } from '@/shared/repositories/refresh-token.repository';
import { UnitOfWorkService } from '@/shared/services/unit-of-work.service';
import { HashingService } from '@/shared/services/hashing.service';

type RecoverPasswordData = RecoverPasswordResponse['data'];

@CommandHandler(RecoverPasswordCommand)
export class RecoverPasswordHandler implements ICommandHandler<RecoverPasswordCommand> {
  constructor(
    private readonly otpCodeService: OtpCodeService,
    private readonly userRepository: UserRepository,
    private readonly emailAddressRepository: EmailAddressRepository,
    private readonly hashingService: HashingService,
    private readonly unitOfWork: UnitOfWorkService,
    private readonly sessionRepository: SessionRepository,
    private readonly refreshTokenRepository: RefreshTokenRepository,
  ) {}

  async execute(command: RecoverPasswordCommand): Promise<RecoverPasswordData> {
    const { email, otpCode, newPassword } = command.payload;

    const account = await this.emailAddressRepository.getPrimaryByEmailWithUser(email);

    if (!account || !(await this.otpCodeService.verifyOTPCode(account, otpCode, 'passwordReset'))) {
      throw new BadRequestException('Invalid or expired OTP code');
    }

    try {
      const hashedPassword = await this.hashingService.hash(newPassword);
      await this.unitOfWork.runInTransaction(async () => {
        await this.userRepository.update(account.userId, { password: hashedPassword });
        await this.sessionRepository.revokeAllByUserId(account.userId);
        await this.refreshTokenRepository.revokeAllByUserId(account.userId);
      });
    } catch (cause) {
      throw new InternalServerErrorException('Failed to reset password', { cause });
    }

    return { success: true };
  }
}
