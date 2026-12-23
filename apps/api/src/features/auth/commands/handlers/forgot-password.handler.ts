import { ForgotPasswordResponse } from '@repo/contracts';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { ForgotPasswordCommand } from '@/features/auth/commands/impl/forgot-password.command';
import { Logger } from '@nestjs/common';
import { EmailAddressRepository } from '@/shared/repositories/email-address.repository';
import { EmailAuthService } from '@/features/auth/services/email-auth.service';

type ForgotPasswordData = ForgotPasswordResponse['data'];

@CommandHandler(ForgotPasswordCommand)
export class ForgotPasswordHandler implements ICommandHandler<ForgotPasswordCommand> {
  private readonly logger = new Logger(ForgotPasswordHandler.name);

  constructor(
    private readonly emailAddressRepository: EmailAddressRepository,
    private readonly emailAuthService: EmailAuthService,
  ) {}

  async execute(command: ForgotPasswordCommand): Promise<ForgotPasswordData> {
    const { email } = command.payload;

    try {
      const account = await this.emailAddressRepository.getPrimaryByEmailWithUser(email);

      if (account) {
        const sent = await this.emailAuthService.beginOtpVerificationViaEmail(
          account,
          'passwordReset',
        );
        if (!sent) {
          this.logger.warn('Password reset email could not be sent');
        }
      }
    } catch (error) {
      this.logger.error('Failed to process password reset request', error);
    }

    return { accepted: true };
  }
}
