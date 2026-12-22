import { CONFIRMATION_STATES } from '../../../platform/contracts/index.mjs';
import { emailField, dateField, timeField, guestsField, nameField } from '../../../platform/server/index.mjs';

function smtpSettings(env) {
  try {
    for (const key of ['SMTP_HOST', 'SMTP_PORT', 'SMTP_SECURE', 'SMTP_USER', 'SMTP_PASS']) {
      const value = env[key];
      if (value === undefined || value === null || value === '' ||
          (key !== 'SMTP_PASS' && typeof value === 'string' && !value.trim())) {
        return { status: 'not_configured' };
      }
      if (typeof value !== 'string') return { status: 'failed' };
    }
    const host = env.SMTP_HOST.trim();
    const portText = env.SMTP_PORT.trim();
    const port = Number(portText);
    const secureText = env.SMTP_SECURE.trim().toLowerCase();
    if (/\s/.test(host) || !/^\d+$/.test(portText) || !Number.isInteger(port) ||
        port < 1 || port > 65535 || !['true', 'false'].includes(secureText)) {
      return { status: 'failed' };
    }
    const secure = secureText === 'true';
    return {
      status: 'ready', from: emailField(env.SMTP_FROM || env.SMTP_USER),
      options: {
        host, port, secure, requireTLS: !secure,
        auth: { user: env.SMTP_USER.trim(), pass: env.SMTP_PASS },
        connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 10000, dnsTimeout: 5000,
        logger: false, debug: false, disableFileAccess: true, disableUrlAccess: true,
      },
    };
  } catch { return { status: 'failed' }; }
}

async function createSmtpTransport(options) {
  const { default: nodemailer } = await import('nodemailer');
  return nodemailer.createTransport(options);
}

function bookingMessage(booking, from) {
  const email = emailField(booking.email);
  const name = nameField(booking.name);
  const date = dateField(booking.date);
  const time = timeField(booking.time);
  const guests = guestsField(booking.guests);
  if (typeof booking.bookingId !== 'string' || !booking.bookingId.trim()) {
    throw new Error('Не указан номер заявки.');
  }
  return {
    from, to: { address: email }, envelope: { from, to: [email] },
    subject: 'Заявка на бронирование — Кофе и Книги',
    text: [
      `Здравствуйте, ${name}!`, '',
      'Мы получили вашу заявку на бронирование.',
      `Номер заявки: ${booking.bookingId}`,
      `Дата: ${date}`, `Время: ${time}`, `Гостей: ${guests}`, '',
      'Это подтверждение получения заявки. Бронирование столика пока не подтверждено.',
      '', 'Кофе и Книги',
    ].join('\n'),
  };
}

export function createConfirmationAdapter({ env = process.env, transportFactory = createSmtpTransport } = {}) {
  const settings = smtpSettings(env);
  let transport;
  function getTransport() {
    transport ??= Promise.resolve().then(() => transportFactory(settings.options));
    return transport;
  }
  return {
    async verify() {
      if (settings.status !== 'ready') return { status: settings.status };
      try {
        const verified = await (await getTransport()).verify();
        return { status: verified === true ? 'ready' : 'failed' };
      } catch { return { status: 'failed' }; }
    },
    async confirm(booking) {
      if (settings.status !== 'ready') return { status: settings.status };
      try {
        const message = bookingMessage(booking, settings.from);
        const info = await (await getTransport()).sendMail(message);
        const recipient = message.to.address.toLowerCase();
        const matches = address => typeof address === 'string' && address.toLowerCase() === recipient;
        const accepted = Array.isArray(info?.accepted) && info.accepted.some(matches);
        const rejected = Array.isArray(info?.rejected) && info.rejected.some(matches);
        return { status: accepted && !rejected ? 'sent' : 'failed' };
      } catch { return { status: 'failed' }; }
    },
  };
}

export async function confirmBooking(bookingId, booking, storage, adapter = createConfirmationAdapter()) {
  let status = 'failed';
  try {
    const result = await adapter.confirm({ ...booking, bookingId });
    if (CONFIRMATION_STATES.includes(result?.status)) status = result.status;
  } catch {}
  const confirmation = { status };
  let recorded = true;
  try {
    await storage.insert('notificationAttempts', {
      bookingId, status: confirmation.status, createdAt: new Date().toISOString(),
    });
  } catch { recorded = false; }
  return { confirmation, recorded };
}
