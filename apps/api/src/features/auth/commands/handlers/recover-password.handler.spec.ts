import { BadRequestException, InternalServerErrorException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { emailAddressBuilder, userBuilder } from '@repo/testing/builders';
import { createMock, DeepMocked } from '@repo/testing/nestjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OtpCodeService } from '@/features/auth/services/otp-code.service';
import { UserRepository } from '@/shared/repositories/user.repository';
import { EmailAddressRepository } from '@/shared/repositories/email-address.repository';
import { RefreshTokenRepository } from '@/shared/repositories/refresh-token.repository';
import { SessionRepository } from '@/shared/repositories/session.repository';
import { UnitOfWorkService } from '@/shared/services/unit-of-work.service';
import { HashingService } from '@/shared/services/hashing.service';
import { RecoverPasswordCommand } from '../impl/recover-password.command';
import { RecoverPasswordHandler } from './recover-password.handler';

describe('RecoverPasswordHandler', () => {
  let handler: RecoverPasswordHandler;
  let otpCodeService: DeepMocked<OtpCodeService>;
  let userRepository: DeepMocked<UserRepository>;
  let emailAddressRepository: DeepMocked<EmailAddressRepository>;
  let hashingService: DeepMocked<HashingService>;
  let refreshTokens: DeepMocked<RefreshTokenRepository>;
  let sessions: DeepMocked<SessionRepository>;
  let unitOfWork: DeepMocked<UnitOfWorkService>;

  beforeEach(async () => {
    otpCodeService = createMock<OtpCodeService>();
    userRepository = createMock<UserRepository>();
    emailAddressRepository = createMock<EmailAddressRepository>();
    hashingService = createMock<HashingService>();
    refreshTokens = createMock<RefreshTokenRepository>();
    sessions = createMock<SessionRepository>();
    unitOfWork = createMock<UnitOfWorkService>();
    unitOfWork.runInTransaction.mockImplementation((work) => work());

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RecoverPasswordHandler,
        { provide: OtpCodeService, useValue: otpCodeService },
        { provide: UserRepository, useValue: userRepository },
        { provide: EmailAddressRepository, useValue: emailAddressRepository },
        { provide: HashingService, useValue: hashingService },
        { provide: RefreshTokenRepository, useValue: refreshTokens },
        { provide: SessionRepository, useValue: sessions },
        { provide: UnitOfWorkService, useValue: unitOfWork },
      ],
    }).compile();

    handler = module.get<RecoverPasswordHandler>(RecoverPasswordHandler);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should be defined', () => {
    expect(handler).toBeDefined();
  });

  describe('execute', () => {
    const mockPayload = {
      email: 'test@example.com',
      otpCode: '12345678',
      newPassword: 'NewPassword123!',
    };
    const command = new RecoverPasswordCommand(mockPayload);

    const user = userBuilder();
    const account = { ...emailAddressBuilder({ email: mockPayload.email, userId: user.id }), user };

    it('updates the password and revokes sessions and refresh tokens in one transaction', async () => {
      emailAddressRepository.getPrimaryByEmailWithUser.mockResolvedValue(account);
      otpCodeService.verifyOTPCode.mockResolvedValue(true);
      hashingService.hash.mockResolvedValue('hashed-password');
      userRepository.update.mockResolvedValue(user);

      await expect(handler.execute(command)).resolves.toEqual({ success: true });

      expect(otpCodeService.verifyOTPCode).toHaveBeenCalledWith(
        account,
        mockPayload.otpCode,
        'passwordReset',
      );
      expect(unitOfWork.runInTransaction).toHaveBeenCalledTimes(1);
      expect(userRepository.update).toHaveBeenCalledWith(user.id, { password: 'hashed-password' });
      expect(sessions.revokeAllByUserId).toHaveBeenCalledWith(user.id);
      expect(refreshTokens.revokeAllByUserId).toHaveBeenCalledWith(user.id);
    });

    it.each([
      ['missing account', null],
      ['invalid code', account],
    ] as const)('rejects a reset for %s with the same error', async (_, result) => {
      emailAddressRepository.getPrimaryByEmailWithUser.mockResolvedValue(result);
      otpCodeService.verifyOTPCode.mockResolvedValue(false);

      await expect(handler.execute(command)).rejects.toEqual(
        new BadRequestException('Invalid or expired OTP code'),
      );
      expect(unitOfWork.runInTransaction).not.toHaveBeenCalled();
    });

    it('reports a write failure without exposing the database error', async () => {
      emailAddressRepository.getPrimaryByEmailWithUser.mockResolvedValue(account);
      otpCodeService.verifyOTPCode.mockResolvedValue(true);
      hashingService.hash.mockResolvedValue('hashed-password');
      userRepository.update.mockRejectedValue(new Error('Database error'));

      await expect(handler.execute(command)).rejects.toMatchObject({
        constructor: InternalServerErrorException,
        message: 'Failed to reset password',
      });
      expect(sessions.revokeAllByUserId).not.toHaveBeenCalled();
      expect(refreshTokens.revokeAllByUserId).not.toHaveBeenCalled();
    });
  });
});
