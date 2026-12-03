"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { authClient } from "@/lib/auth/client";
import { forgetMe } from "@/lib/me";

type Step = "signin" | "signup" | "verify" | "forgot" | "reset";

const input =
  "h-14 w-full bg-surface-sunken px-4 text-[1.0625rem] font-semibold text-ink shadow-[inset_0_-3px_0_var(--color-line-strong)] focus:shadow-[inset_0_-3px_0_var(--color-ink)]";
const button =
  "flex min-h-12 items-center justify-center bg-ink px-4 font-bold text-on-ink disabled:opacity-60";

/** Messages lisibles pour les erreurs les plus courantes de Better Auth */
function explain(error: { code?: string; message?: string; status?: number } | null): string {
  const code = error?.code ?? "";
  if (code.includes("INVALID_EMAIL_OR_PASSWORD") || error?.status === 401)
    return "E-mail ou mot de passe incorrect.";
  if (code.includes("USER_ALREADY_EXISTS"))
    return "Un compte existe déjà avec cet e-mail : connectez-vous.";
  if (code.includes("PASSWORD_TOO_SHORT"))
    return "Le mot de passe doit contenir au moins 8 caractères.";
  if (code.includes("INVALID_OTP") || code.includes("OTP")) return "Code invalide ou expiré.";
  if (error?.status === 429) return "Trop de tentatives : patientez un peu avant de réessayer.";
  return "Une erreur est survenue. Réessayez dans un instant.";
}

/** Connexion avec Google : visible une fois le fournisseur activé dans Neon Auth */
export const GOOGLE_SIGNIN = process.env.NEXT_PUBLIC_GOOGLE_SIGNIN === "1";

/** Logo « G » de Google, en couleurs (exigé par les règles de marque de Google) */
function GoogleLogo() {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" className="size-5 shrink-0">
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
      />
    </svg>
  );
}

/**
 * « Continuer avec Google » : Google renvoie vers Neon Auth, qui renvoie vers /connexion/retour
 * (ouverture de la session, puis la page demandée, ou « Êtes-vous nageur ? » pour un nouveau
 * compte). Un compte e-mail existant à la même adresse est relié par Neon Auth.
 */
function GoogleButton({ next, onError }: { next: string; onError: (message: string) => void }) {
  const [busy, setBusy] = useState(false);
  const back = (nouveau: boolean) => {
    const url = new URL("/connexion/retour", window.location.origin);
    url.searchParams.set("suite", next);
    if (nouveau) url.searchParams.set("nouveau", "1");
    return url.href;
  };
  const start = async () => {
    setBusy(true);
    const errorUrl = new URL("/connexion", window.location.origin);
    errorUrl.searchParams.set("suite", next);
    errorUrl.searchParams.set("erreur", "google");
    const { error } = await authClient.signIn.social({
      provider: "google",
      callbackURL: back(false),
      newUserCallbackURL: back(true),
      errorCallbackURL: errorUrl.href,
    });
    // En cas de succès, le navigateur part déjà vers Google
    if (error) {
      setBusy(false);
      onError("La connexion avec Google n'a pas pu démarrer. Réessayez dans un instant.");
    }
  };
  return (
    <button
      type="button"
      onClick={start}
      disabled={busy}
      className="flex min-h-12 items-center justify-center gap-3 bg-surface px-4 font-bold text-ink shadow-[inset_0_0_0_2px_var(--color-line-strong)] disabled:opacity-60"
    >
      <GoogleLogo />
      {busy ? "Un instant…" : "Continuer avec Google"}
    </button>
  );
}

export function AuthForm({ next, googleError = false }: { next: string; googleError?: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  // Nouveau compte : après la vérification, on demande s'il s'agit d'un nageur
  const [created, setCreated] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(
    googleError ? "La connexion avec Google a échoué ou a été annulée." : null,
  );
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } finally {
      setBusy(false);
    }
  }

  const done = () => {
    forgetMe();
    router.push(created ? `/compte/profil?suite=${encodeURIComponent(next)}` : next);
    router.refresh();
  };

  async function sendCode(type: "email-verification" | "forget-password") {
    const { error } = await authClient.emailOtp.sendVerificationOtp({ email, type });
    if (error) throw new Error(explain(error));
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      try {
        if (step === "signin") {
          const { error } = await authClient.signIn.email({ email, password });
          if (error?.code?.includes("EMAIL_NOT_VERIFIED")) {
            await sendCode("email-verification");
            setInfo("Votre e-mail n'est pas encore vérifié : un code vient de vous être envoyé.");
            setStep("verify");
            return;
          }
          if (error) throw new Error(explain(error));
          done();
        } else if (step === "signup") {
          const name = `${firstName.trim()} ${lastName.trim()}`.trim();
          const { error } = await authClient.signUp.email({ email, password, name: name || email });
          if (error) throw new Error(explain(error));
          setCreated(true);
          await sendCode("email-verification");
          setInfo(`Un code de vérification a été envoyé à ${email}.`);
          setStep("verify");
        } else if (step === "verify") {
          const { error } = await authClient.emailOtp.verifyEmail({ email, otp: code.trim() });
          if (error) throw new Error(explain(error));
          // Selon la configuration, la vérification ouvre déjà la session ; sinon on se connecte
          const session = await authClient.getSession();
          if (!session.data && password) {
            const signin = await authClient.signIn.email({ email, password });
            if (signin.error) throw new Error(explain(signin.error));
          }
          done();
        } else if (step === "forgot") {
          await sendCode("forget-password");
          setInfo(`Si un compte existe pour ${email}, un code vient d'être envoyé.`);
          setStep("reset");
        } else if (step === "reset") {
          const { error } = await authClient.emailOtp.resetPassword({
            email,
            otp: code.trim(),
            password,
          });
          if (error) throw new Error(explain(error));
          setInfo("Mot de passe modifié : vous pouvez vous connecter.");
          setCode("");
          setStep("signin");
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Une erreur est survenue.");
      }
    });
  };

  const titles: Record<Step, string> = {
    signin: "Se connecter",
    signup: "Créer un compte",
    verify: "Vérifier votre e-mail",
    forgot: "Mot de passe oublié",
    reset: "Nouveau mot de passe",
  };

  return (
    // method et action explicites : les gestionnaires de mots de passe (trousseau iCloud,
    // Chrome, Android) y reconnaissent un formulaire de connexion
    <form method="post" action="#" onSubmit={onSubmit} className="flex flex-col gap-4">
      <h1 className="display-l uppercase">{titles[step]}</h1>
      {GOOGLE_SIGNIN && (step === "signin" || step === "signup") && (
        <>
          <GoogleButton next={next} onError={setError} />
          <p className="flex items-center gap-3 text-sm font-bold text-text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">
            ou avec votre e-mail
          </p>
        </>
      )}
      {info && (
        <p
          role="status"
          className="bg-surface-sunken px-4 py-3 text-[0.9375rem] text-text-secondary"
        >
          {info}
        </p>
      )}

      {step === "signup" && (
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-sm font-bold text-text-secondary">
            Prénom
            <input
              className={input}
              required
              name="given-name"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              autoComplete="given-name"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-bold text-text-secondary">
            Nom
            <input
              className={input}
              required
              name="family-name"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              autoComplete="family-name"
            />
          </label>
        </div>
      )}

      {step !== "verify" && step !== "reset" && (
        <label className="flex flex-col gap-1 text-sm font-bold text-text-secondary">
          E-mail
          <input
            className={input}
            type="email"
            name="email"
            id="email"
            inputMode="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            // « username » associe l'e-mail au mot de passe enregistré
            autoComplete="username"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "auth-error" : undefined}
          />
        </label>
      )}

      {(step === "verify" || step === "reset") && (
        <label className="flex flex-col gap-1 text-sm font-bold text-text-secondary">
          Code reçu par e-mail
          <input
            className={`${input} tracking-widest`}
            inputMode="numeric"
            name="one-time-code"
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoComplete="one-time-code"
          />
        </label>
      )}

      {/* Étape « nouveau mot de passe » : l'e-mail caché permet au gestionnaire d'enregistrer le
          nouveau mot de passe pour le bon compte */}
      {step === "reset" && (
        <input type="email" name="email" value={email} autoComplete="username" readOnly hidden />
      )}

      {(step === "signin" || step === "signup" || step === "reset") && (
        <label className="flex flex-col gap-1 text-sm font-bold text-text-secondary">
          {step === "reset" ? "Nouveau mot de passe" : "Mot de passe"}
          <input
            className={input}
            type="password"
            name="password"
            id="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={step === "signin" ? "current-password" : "new-password"}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "auth-error" : undefined}
          />
        </label>
      )}

      {error && (
        <p id="auth-error" role="alert" className="text-[0.9375rem] font-semibold text-danger">
          {error}
        </p>
      )}
      <button type="submit" className={button} disabled={busy}>
        {busy ? "Un instant…" : titles[step]}
      </button>

      <div className="flex flex-col gap-1 text-sm">
        {step === "signin" && (
          <>
            <button
              type="button"
              className="min-h-9 text-left font-bold underline"
              onClick={() => setStep("signup")}
            >
              Pas encore de compte ? Créer un compte
            </button>
            <button
              type="button"
              className="min-h-9 text-left font-bold underline"
              onClick={() => setStep("forgot")}
            >
              Mot de passe oublié
            </button>
          </>
        )}
        {step !== "signin" && (
          <button
            type="button"
            className="min-h-9 text-left font-bold underline"
            onClick={() => {
              setStep("signin");
              setError(null);
            }}
          >
            ← Retour à la connexion
          </button>
        )}
        {step === "verify" && (
          <button
            type="button"
            className="min-h-9 text-left font-bold underline"
            onClick={() =>
              run(() => sendCode("email-verification").then(() => setInfo("Nouveau code envoyé.")))
            }
          >
            Renvoyer le code
          </button>
        )}
      </div>
    </form>
  );
}
