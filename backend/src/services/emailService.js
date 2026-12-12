import nodemailer from 'nodemailer';

let cachedTransporter = null;
let cachedConfigKey = '';

function getTransporter() {
  const host = process.env.SMTP_HOST || 'smtp.gmail.com';
  const port = Number(process.env.SMTP_PORT || 465);
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').replace(/\s+/g, '').trim();

  if (!user || !pass) {
    return null;
  }

  const key = `${host}:${port}:${user}`;
  if (cachedTransporter && cachedConfigKey === key) {
    return cachedTransporter;
  }

  cachedTransporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass }
  });
  cachedConfigKey = key;
  return cachedTransporter;
}

export async function sendPasswordResetEmail({ to, name, resetCode, resetLink }) {
  const transporter = getTransporter();
  if (!transporter) {
    return { sent: false, reason: 'SMTP_NOT_CONFIGURED' };
  }

  const from = process.env.SMTP_FROM || `"V RIDE" <${process.env.SMTP_USER}>`;
  const displayName = name || 'User';
  const baseUrl = (process.env.FRONTEND_URL || 'https://vridee.com').replace(/\/+$/, '');
  const link =
    resetLink ||
    `${baseUrl}/reset-password?email=${encodeURIComponent(to)}&code=${encodeURIComponent(resetCode)}`;

  await transporter.sendMail({
    from,
    to,
    subject: 'V RIDE – Reset Your Password',
    text: `Hi ${displayName},\n\nClick the link below to reset your V RIDE password (valid for 15 minutes):\n${link}\n\nOr enter this 6-digit reset code: ${resetCode}\n\nIf you did not request a password reset, please ignore this email.\n\n- V RIDE Team`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 16px; overflow: hidden;">
        <div style="background: #10151F; color: #ffffff; padding: 18px 24px;">
          <span style="display: inline-block; background: #FFD000; color: #000000; font-weight: 900; padding: 4px 10px; border-radius: 8px; font-size: 14px;">V RIDE</span>
          <h2 style="margin: 12px 0 0; font-size: 18px;">Reset Your Password</h2>
        </div>
        <div style="padding: 24px; background: #ffffff; color: #111827;">
          <p style="margin: 0 0 12px; font-size: 14px;">Hi <strong>${displayName}</strong>,</p>
          <p style="margin: 0 0 18px; font-size: 14px; color: #4b5563;">Click the button below to open the V RIDE password reset page. This link expires in <strong>15 minutes</strong>.</p>
          <div style="text-align: center; margin-bottom: 20px;">
            <a href="${link}" style="display: inline-block; background: #FFD000; color: #000000; font-weight: 900; text-decoration: none; padding: 12px 28px; border-radius: 12px; font-size: 14px;">
              Reset Password &rarr;
            </a>
          </div>
          <p style="margin: 0 0 8px; font-size: 12px; color: #6b7280;">Or enter this 6-digit code manually:</p>
          <div style="background: #FFF9DB; border: 2px solid #FFD000; border-radius: 12px; padding: 12px; text-align: center; margin-bottom: 18px;">
            <span style="font-size: 24px; font-weight: 900; letter-spacing: 6px; color: #111827;">${resetCode}</span>
          </div>
          <p style="margin: 0; font-size: 11px; color: #6b7280;">If the button doesn't work, copy and paste this link into your browser:<br/><a href="${link}" style="color: #2563eb; word-break: break-all;">${link}</a></p>
        </div>
      </div>
    `
  });

  return { sent: true };
}
