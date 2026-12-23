import {
  Injectable,
  Inject,
  Logger,
  InternalServerErrorException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { HashingService } from '@/shared/services/hashing.service';
import { Redis } from 'ioredis';
import * as crypto from 'crypto';
import type { EmailAddress } from '@repo/db';
import {
  OTP_CODE_TTL,
  OTP_MAX_VERIFY_ATTEMPTS,
  OTP_RESEND_COOLDOWN_SECONDS,
} from '@/features/auth/constants/auth.constants';

@Injectable()
export class OtpCodeService {
  private readonly logger = new Logger(OtpCodeService.name);

  private async releaseClaimLock(claimKey: string, claimToken: string): Promise<void> {
    try {
      await this.redis.eval(
        'if redis.call("GET", KEYS[1]) == ARGV[1] then return redis.call("DEL", KEYS[1]) else return 0 end',
        1,
        claimKey,
        claimToken,
      );
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      this.logger.warn(`Failed to release OTP claim lock for key ${claimKey}: ${errorMessage}`);
    }
  }

  constructor(
    private readonly hashingService: HashingService,
    @Inject('REDIS_CLIENT') private readonly redis: Redis,
  ) {}

  async generateOTPCode(
    emailObj: EmailAddress,
    otpType: 'emailVerification' | 'passwordReset',
  ): Promise<string> {
    // Cooldown lives in Redis, so it holds across API instances and across every flow that
    // issues codes (register, resend, forgot password).
    const cooldownKey = `otp:cooldown:${otpType}:${emailObj.email}`;
    let cooldownSet: string | null;
    try {
      cooldownSet = await this.redis.set(cooldownKey, '1', 'EX', OTP_RESEND_COOLDOWN_SECONDS, 'NX');
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      this.logger.error(`Error checking OTP cooldown for email id ${emailObj.id}: ${errorMessage}`);
      throw new InternalServerErrorException('Failed to generate OTP code');
    }
    if (cooldownSet !== 'OK') {
      throw new HttpException(
        `Please wait ${OTP_RESEND_COOLDOWN_SECONDS} seconds before requesting another code`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    try {
      const otp = crypto.randomInt(10000000, 99999999).toString();
      const hashedOtp = await this.hashingService.hash(otp);
      const key = `otp:${otpType}:${emailObj.email}`;

      this.logger.log(`Generated OTP for email id ${emailObj.id} and type ${otpType}`);

      await this.redis.set(key, hashedOtp, 'EX', OTP_CODE_TTL * 60);
      await this.redis.del(`otp:attempts:${otpType}:${emailObj.email}`);

      return otp;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';

      this.logger.error(
        `Error generating OTP for email id ${emailObj.id} and type ${otpType}: ${errorMessage}`,
      );
      throw new InternalServerErrorException('Failed to generate OTP code');
    }
  }

  async verifyOTPCode(
    emailObj: EmailAddress,
    otp: string,
    otpType: 'emailVerification' | 'passwordReset',
  ): Promise<boolean> {
    const key = `otp:${otpType}:${emailObj.email}`;
    const claimKey = `${key}:claim`;
    const claimToken = crypto.randomUUID();
    const claimTtlMs = 5000; //time in milliseconds to hold the claim lock, of the verification

    try {
      const claimResult = await this.redis.set(claimKey, claimToken, 'PX', claimTtlMs, 'NX');

      if (claimResult !== 'OK') {
        this.logger.warn(
          `OTP verification already in progress for email id ${emailObj.id} and type ${otpType}`,
        );
        return false;
      }

      const storedOtp = await this.redis.get(key);

      if (!storedOtp) {
        this.logger.warn(`No OTP found for email id ${emailObj.id} and type ${otpType}`);
        return false;
      }

      const attemptsKey = `otp:attempts:${otpType}:${emailObj.email}`;
      const attempts = Number((await this.redis.get(attemptsKey)) ?? 0);
      if (attempts >= OTP_MAX_VERIFY_ATTEMPTS) {
        this.logger.warn(`OTP attempts exhausted for email id ${emailObj.id} and type ${otpType}`);
        await this.redis.del(key);
        return false;
      }

      const isMatch = await this.hashingService.compare(otp, storedOtp);

      if (!isMatch) {
        const failed = await this.redis.incr(attemptsKey);
        if (failed === 1) {
          await this.redis.expire(attemptsKey, OTP_CODE_TTL * 60);
        }
        if (failed >= OTP_MAX_VERIFY_ATTEMPTS) {
          await this.redis.del(key);
        }
      }

      if (isMatch) {
        this.logger.log(
          `OTP for email id ${emailObj.id} and type ${otpType} verified successfully`,
        );
        await this.redis.del(key);
        await this.redis.del(attemptsKey);
      } else {
        this.logger.warn(`OTP for email id ${emailObj.id} and type ${otpType} verification failed`);
      }

      return isMatch;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';

      this.logger.error(
        `Error verifying OTP for email id ${emailObj.id} and type ${otpType}: ${errorMessage}`,
      );
      throw new InternalServerErrorException('Failed to verify OTP code');
    } finally {
      await this.releaseClaimLock(claimKey, claimToken);
    }
  }
}
