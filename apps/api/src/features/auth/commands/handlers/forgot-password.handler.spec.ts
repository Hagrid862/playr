import { Test, TestingModule } from '@nestjs/testing';
import { emailAddressBuilder, userBuilder } from '@repo/testing/builders';
import { createMock, DeepMocked } from '@repo/testing/nestjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EmailAddressRepository } from '@/shared/repositories/email-address.repository';
import { EmailAuthService } from '@/features/auth/services/email-auth.service';
import { ForgotPasswordCommand } from '../impl/forgot-password.command';
import { ForgotPasswordHandler } from './forgot-password.handler';

describe('ForgotPasswordHandler', () => {
  let handler: ForgotPasswordHandler;
  let emailAddressRepository: DeepMocked<EmailAddressRepository>;
  let emailAuthService: DeepMocked<EmailAuthService>;

  beforeEach(async () => {
    emailAddressRepository = createMock<EmailAddressRepository>();
    emailAuthService = createMock<EmailAuthService>();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ForgotPasswordHandler,
        { provide: EmailAddressRepository, useValue: emailAddressRepository },
        { provide: EmailAuthService, useValue: emailAuthService },
      ],
    }).compile();

    handler = module.get<ForgotPasswordHandler>(ForgotPasswordHandler);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should be defined', () => {
    expect(handler).toBeDefined();
  });

  describe('execute', () => {
    const mockPayload = { email: 'test@example.com' };
    const command = new ForgotPasswordCommand(mockPayload);

    const account = { ...emailAddressBuilder(mockPayload), user: userBuilder() };

    it.each([true, false])('accepts known email regardless of delivery result %s', async (sent) => {
      emailAddressRepository.getPrimaryByEmailWithUser.mockResolvedValue(account);
      emailAuthService.beginOtpVerificationViaEmail.mockResolvedValue(sent);

      await expect(handler.execute(command)).resolves.toEqual({ accepted: true });
      expect(emailAuthService.beginOtpVerificationViaEmail).toHaveBeenCalledWith(
        account,
        'passwordReset',
      );
    });

    it('accepts an unknown address', async () => {
      emailAddressRepository.getPrimaryByEmailWithUser.mockResolvedValue(null);

      await expect(handler.execute(command)).resolves.toEqual({ accepted: true });
      expect(emailAuthService.beginOtpVerificationViaEmail).not.toHaveBeenCalled();
    });

    it('accepts the request when the email lookup fails', async () => {
      emailAddressRepository.getPrimaryByEmailWithUser.mockRejectedValue(new Error('DB error'));

      await expect(handler.execute(command)).resolves.toEqual({ accepted: true });
      expect(emailAuthService.beginOtpVerificationViaEmail).not.toHaveBeenCalled();
    });
  });
});
