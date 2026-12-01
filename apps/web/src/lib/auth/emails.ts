/**
 * E-mails d'authentification en français, envoyés par l'app (webhook `send.otp` de Neon Auth)
 * plutôt que par l'expéditeur partagé de Neon, qui écrit en anglais depuis son propre domaine.
 */

export type OtpType = "sign-in" | "email-verification" | "forget-password";

export interface AuthEmail {
  subject: string;
  text: string;
  html: string;
}

const INTRO: Record<OtpType, { subject: string; lead: string }> = {
  "email-verification": {
    subject: "Votre code de vérification Intothepool",
    lead: "Pour confirmer votre adresse e-mail et terminer la création de votre compte, saisissez ce code :",
  },
  "forget-password": {
    subject: "Réinitialiser votre mot de passe Intothepool",
    lead: "Pour choisir un nouveau mot de passe, saisissez ce code :",
  },
  "sign-in": {
    subject: "Votre code de connexion Intothepool",
    lead: "Pour vous connecter, saisissez ce code :",
  },
};

const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c,
  );

/** Validité du code en minutes, arrondie, d'après l'expiration annoncée par Neon Auth */
export function minutesLeft(expiresAt: string | undefined, now: Date = new Date()): number | null {
  if (!expiresAt) return null;
  const ms = new Date(expiresAt).getTime() - now.getTime();
  return Number.isFinite(ms) && ms > 0 ? Math.max(1, Math.round(ms / 60_000)) : null;
}

export function otpEmail(
  type: OtpType,
  code: string,
  options: { name?: string | null; minutes?: number | null } = {},
): AuthEmail {
  const { subject, lead } = INTRO[type];
  const firstName = options.name?.trim().split(/\s+/)[0];
  const hello = firstName && !firstName.includes("@") ? `Bonjour ${firstName},` : "Bonjour,";
  const validity = options.minutes ? `Ce code est valable ${options.minutes} minutes.` : "";
  const ignore =
    type === "forget-password"
      ? "Si vous n'avez pas demandé à changer de mot de passe, ignorez cet e-mail : il ne se passera rien."
      : "Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail.";

  const text = [
    hello,
    "",
    lead,
    "",
    code,
    "",
    validity,
    ignore,
    "",
    "Intothepool, le compagnon de compétition de natation",
  ]
    .filter((line, i, all) => line !== "" || all[i - 1] !== "")
    .join("\n");

  const p = (s: string) =>
    s
      ? `<p style="margin:0 0 16px;font-size:16px;line-height:1.5;color:#3d4e62">${escapeHtml(s)}</p>`
      : "";
  const html = `<!doctype html>
<html lang="fr">
<body style="margin:0;padding:0;background:#eef2f6;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef2f6;padding:24px 12px">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff">
<tr><td style="background:#0e1f33;padding:20px 24px;color:#ffffff;font-size:20px;font-weight:800;letter-spacing:1px;text-transform:uppercase">Intothepool</td></tr>
<tr><td style="padding:24px">
${p(hello)}
${p(lead)}
<p style="margin:0 0 16px;font-size:34px;font-weight:800;letter-spacing:8px;color:#0e1f33">${escapeHtml(code)}</p>
${p(validity)}
${p(ignore)}
</td></tr>
<tr><td style="padding:16px 24px;border-top:1px solid #e3e9f0;font-size:13px;color:#5b6b7d">Intothepool, le compagnon de compétition de natation</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  return { subject, text, html };
}
