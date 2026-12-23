/**
 * time to live for OTP code in minutes.
 * OTP code is sent to the user's email'.
 */

export const OTP_CODE_TTL = 15;

/** Minimum seconds between OTP sends for the same email and type (login/register/resend share it). */
export const OTP_RESEND_COOLDOWN_SECONDS = 60;

/** Wrong guesses allowed per issued code before it is invalidated. */
export const OTP_MAX_VERIFY_ATTEMPTS = 5;
