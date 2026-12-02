import nodemailer from 'nodemailer';
import { env } from '../../config/environment.js';
import { logger } from '../../utils/logger.js';

/**
 * Outgoing email / SMS gateway.
 *
 * When SMTP is configured (SMTP_HOST set) OTP emails are delivered for real through nodemailer.
 * When it is not configured we fall back to logging the code so local development keeps working:
 * the code is printed only in development and is never logged in production or test.
 */

let transporter = null;

const getTransporter = () => {
  if (!env.mailEnabled) return null;
  if (transporter) return transporter;
  transporter = nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.secure,
    ...(env.smtp.user ? { auth: { user: env.smtp.user, pass: env.smtp.pass } } : {}),
  });
  return transporter;
};

const OTP_TTL_MINUTES = Math.max(1, Math.round(env.otpTtlMs / 60000));

const OTP_SUBJECTS = {
  REGISTRATION: 'Mã xác thực đăng ký tài khoản',
  PASSWORD_RESET: 'Mã đặt lại mật khẩu',
  LOGIN: 'Mã đăng nhập',
};

export const notificationService = {
  async sendOtp({ channel, destination, otp, purpose }) {
    const mailer = channel === 'EMAIL' ? getTransporter() : null;

    if (mailer) {
      const subject = OTP_SUBJECTS[purpose] ?? 'Mã xác thực (OTP)';
      const text = `Mã OTP của bạn là ${otp}. Mã có hiệu lực trong ${OTP_TTL_MINUTES} phút. Nếu bạn không yêu cầu, hãy bỏ qua email này.`;
      try {
        await mailer.sendMail({ from: env.smtp.from, to: destination, subject, text });
        logger.info('OTP email sent', { purpose, channel });
        return;
      } catch (err) {
        // SMTP misconfigured or provider rejected auth: never block the caller (register/login).
        logger.error('OTP email send failed, falling back to log', { purpose, channel, message: err.message });
      }
    }

    // No email transport configured (or send failed): log instead of failing.
    if (env.isDev) {
      // eslint-disable-next-line no-console
      console.log(`\n[MOCK ${channel}] to=${destination} purpose=${purpose} OTP=${otp}\n`);
    } else {
      logger.warn('OTP not delivered', { purpose, channel });
    }
  },
};