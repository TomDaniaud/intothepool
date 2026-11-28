"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { authClient } from "@/lib/auth/client";

type Step = "signin" | "signup" | "verify" | "forgot" | "reset";

const input =
  "w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-base outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-200";
const button =
  "w-full rounded-xl bg-sky-700 px-4 py-3 font-medium text-white hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-60";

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

export function AuthForm({ next }: { next: string }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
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
    router.push(next);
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
          const { error } = await authClient.signUp.email({ email, password, name: name || email });
          if (error) throw new Error(explain(error));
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
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">{titles[step]}</h1>
      {info && <p className="rounded-xl bg-sky-50 p-3 text-sm text-sky-900">{info}</p>}

      {step === "signup" && (
        <label className="flex flex-col gap-1 text-sm font-medium text-neutral-700">
          Prénom (facultatif)
          <input
            className={input}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="given-name"
          />
        </label>
      )}

      {step !== "verify" && step !== "reset" && (
        <label className="flex flex-col gap-1 text-sm font-medium text-neutral-700">
          E-mail
          <input
            className={input}
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
          />
        </label>
      )}

      {(step === "verify" || step === "reset") && (
        <label className="flex flex-col gap-1 text-sm font-medium text-neutral-700">
          Code reçu par e-mail
          <input
            className={`${input} tracking-widest`}
            inputMode="numeric"
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoComplete="one-time-code"
          />
        </label>
      )}

      {(step === "signin" || step === "signup" || step === "reset") && (
        <label className="flex flex-col gap-1 text-sm font-medium text-neutral-700">
          {step === "reset" ? "Nouveau mot de passe" : "Mot de passe"}
          <input
            className={input}
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={step === "signin" ? "current-password" : "new-password"}
          />
        </label>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}
      <button type="submit" className={button} disabled={busy}>
        {busy ? "Un instant…" : titles[step]}
      </button>

      <div className="flex flex-col gap-1 text-sm">
        {step === "signin" && (
          <>
            <button
              type="button"
              className="text-left text-sky-700 hover:underline"
              onClick={() => setStep("signup")}
            >
              Pas encore de compte ? Créer un compte
            </button>
            <button
              type="button"
              className="text-left text-sky-700 hover:underline"
              onClick={() => setStep("forgot")}
            >
              Mot de passe oublié
            </button>
          </>
        )}
        {step !== "signin" && (
          <button
            type="button"
            className="text-left text-sky-700 hover:underline"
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
            className="text-left text-sky-700 hover:underline"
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
