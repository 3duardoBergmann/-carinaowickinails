import 'server-only';

/**
 * Envio de códigos de verificação.
 * - E-mail: Resend (RESEND_API_KEY + EMAIL_FROM)
 * - SMS: Twilio (TWILIO_ACCOUNT_SID + TWILIO_AUTH_TOKEN + TWILIO_FROM)
 * Sem provedor configurado, em desenvolvimento o código aparece apenas no terminal do servidor.
 */
export const emailEnabled = () => !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
export const smsEnabled = () =>
  !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM);
export const devDelivery = () =>
  (process.env.NODE_ENV !== 'production' || !!process.env.E2E_OTP_FILE) && !emailEnabled() && !smsEnabled();

export async function sendEmail(to: string, subject: string, text: string) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.EMAIL_FROM, to, subject, text }),
  });
  if (!res.ok) throw new Error(`email ${res.status}`);
}

export async function sendSms(toE164Digits: string, text: string) {
  const sid = process.env.TWILIO_ACCOUNT_SID!;
  const body = new URLSearchParams({ To: `+${toE164Digits}`, From: process.env.TWILIO_FROM!, Body: text });
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  });
  if (!res.ok) throw new Error(`sms ${res.status}`);
}

/** Entrega o código pelo melhor canal disponível. Retorna o canal usado ou null. */
export async function deliverCode(phone: string, email: string | null, code: string): Promise<'sms' | 'email' | 'dev' | null> {
  const text = `Carina Owicki Nail Designer: seu código é ${code}. Ele vale por 10 minutos.`;
  if (smsEnabled()) {
    await sendSms(phone, text);
    return 'sms';
  }
  if (emailEnabled() && email) {
    await sendEmail(email, 'Seu código de acesso', text);
    return 'email';
  }
  if (process.env.E2E_OTP_FILE) {
    // somente no banco isolado dos testes automatizados
    const fs = await import('node:fs');
    fs.writeFileSync(process.env.E2E_OTP_FILE, JSON.stringify({ phone, code }));
    return 'dev';
  }
  if (devDelivery()) {
    console.info(`\n[DEV] Código de verificação para ${phone}: ${code}\n`);
    return 'dev';
  }
  return null;
}
