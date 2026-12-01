import { minutesLeft, type OtpType, otpEmail } from "@/lib/auth/emails";
import { verifyNeonWebhook } from "@/lib/auth/webhook";

interface OtpEvent {
  event_id: string;
  event_type: string;
  user?: { email?: string; name?: string };
  event_data?: {
    otp_code?: string;
    otp_type?: string;
    expires_at?: string;
    delivery_preference?: "email" | "sms";
  };
}

const OTP_TYPES: OtpType[] = ["sign-in", "email-verification", "forget-password"];

/**
 * Webhook Neon Auth `send.otp` : l'app envoie elle-même les codes (inscription, mot de passe
 * oublié) en français, depuis son domaine, via Resend. Une fois ce webhook activé dans Neon,
 * Neon n'envoie plus ses propres e-mails : si l'envoi échoue ici, le code ne part pas.
 *
 * Variables : RESEND_API_KEY, AUTH_EMAIL_FROM (ex. « Intothepool <bonjour@intothepool.fr> »).
 */
export async function POST(request: Request) {
  const raw = await request.text();
  let event: OtpEvent;
  try {
    event = (await verifyNeonWebhook(raw, request.headers)) as OtpEvent;
  } catch (error) {
    console.warn("Webhook Neon Auth refusé", error);
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  // Seuls les codes par e-mail nous concernent ; le reste est acquitté sans rien faire
  if (event.event_type !== "send.otp" || event.event_data?.delivery_preference === "sms")
    return Response.json({ ok: true });

  const to = event.user?.email;
  const code = event.event_data?.otp_code;
  const type = event.event_data?.otp_type as OtpType | undefined;
  if (!to || !code || !type || !OTP_TYPES.includes(type))
    return Response.json({ error: "invalid" }, { status: 400 });

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.AUTH_EMAIL_FROM;
  if (!apiKey || !from) {
    console.error("RESEND_API_KEY ou AUTH_EMAIL_FROM manquant : code non envoyé");
    return Response.json({ error: "not_configured" }, { status: 503 });
  }

  const email = otpEmail(type, code, {
    name: event.user?.name,
    minutes: minutesLeft(event.event_data?.expires_at),
  });
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      // Neon renvoie le même événement en cas de nouvel essai : jamais deux e-mails
      "Idempotency-Key": `neon-auth-${event.event_id}`,
    },
    body: JSON.stringify({ from, to: [to], ...email }),
  }).catch(() => null);

  if (!res?.ok) {
    console.error("Envoi du code impossible", res?.status, await res?.text().catch(() => ""));
    // 502 : Neon réessaie (jusqu'à 3 fois)
    return Response.json({ error: "send_failed" }, { status: 502 });
  }
  return Response.json({ ok: true });
}
