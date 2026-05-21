const nodemailer = require('nodemailer');

let transporter = null;

const canUseSmtp = () => (
  Boolean(process.env.SMTP_HOST)
  && Boolean(process.env.SMTP_PORT)
  && Boolean(process.env.SMTP_USER)
  && Boolean(process.env.SMTP_PASS)
);

const getTransporter = () => {
  if (!canUseSmtp()) return null;
  if (transporter) return transporter;

  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: String(process.env.SMTP_SECURE || 'false') === 'true',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  return transporter;
};

exports.sendInviteEmail = async ({ to, inviterName, organizationName, inviteLink, roleLabel }) => {
  const subject = `You're invited to join ${organizationName} on Managem`;
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;line-height:1.5">
      <h2 style="margin-bottom:8px">Join ${organizationName}</h2>
      <p>${inviterName} invited you to join as <strong>${roleLabel}</strong>.</p>
      <p>Click below to accept your invitation and set up your account:</p>
      <p><a href="${inviteLink}" style="display:inline-block;padding:10px 14px;background:#1d4ed8;color:#fff;text-decoration:none;border-radius:8px">Accept Invitation</a></p>
      <p style="font-size:12px;color:#666">If the button does not work, copy and paste this URL:<br/>${inviteLink}</p>
    </div>
  `;

  const transport = getTransporter();
  if (!transport) {
    console.log('[MAILER:DEV] Invitation email fallback');
    console.log({ to, subject, inviteLink });
    return { delivered: false, mode: 'dev-log' };
  }

  await transport.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to,
    subject,
    html,
  });

  return { delivered: true, mode: 'smtp' };
};
