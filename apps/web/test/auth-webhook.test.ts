import { generateKeyPairSync, sign } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { minutesLeft, otpEmail } from "../src/lib/auth/emails";

vi.mock("server-only", () => ({}));
const { verifyNeonWebhook } = await import("../src/lib/auth/webhook");

const { publicKey, privateKey } = generateKeyPairSync("ed25519");
const KID = "test-kid";

/** Signe comme Neon Auth : JWS détaché, horodatage + corps en base64url */
function signed(body: string, timestamp = Date.now()) {
  const header = Buffer.from(JSON.stringify({ alg: "EdDSA", kid: KID })).toString("base64url");
  const payload = Buffer.from(`${timestamp}.${Buffer.from(body).toString("base64url")}`);
  const input = `${header}.${payload.toString("base64url")}`;
  const sig = sign(null, Buffer.from(input), privateKey).toString("base64url");
  return new Headers({
    "x-neon-signature": `${header}..${sig}`,
    "x-neon-signature-kid": KID,
    "x-neon-timestamp": String(timestamp),
  });
}

beforeAll(() => {
  process.env.NEON_AUTH_BASE_URL = "https://auth.example";
  const jwk = { ...publicKey.export({ format: "jwk" }), kid: KID };
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify({ keys: [jwk] }))),
  );
});
afterAll(() => vi.unstubAllGlobals());

describe("verifyNeonWebhook", () => {
  const body = JSON.stringify({ event_type: "send.otp", event_data: { otp_code: "123456" } });

  it("accepte une signature valide", async () => {
    await expect(verifyNeonWebhook(body, signed(body))).resolves.toMatchObject({
      event_type: "send.otp",
    });
  });

  it("refuse un corps modifié", async () => {
    const headers = signed(body);
    await expect(verifyNeonWebhook(body.replace("123456", "000000"), headers)).rejects.toThrow(
      "Signature invalide",
    );
  });

  it("refuse une requête trop ancienne", async () => {
    await expect(
      verifyNeonWebhook(body, signed(body, Date.now() - 10 * 60 * 1000)),
    ).rejects.toThrow("Horodatage");
  });

  it("refuse sans signature", async () => {
    await expect(verifyNeonWebhook(body, new Headers())).rejects.toThrow("manquants");
  });
});

describe("otpEmail", () => {
  it("écrit en français, avec le prénom et la durée", () => {
    const mail = otpEmail("forget-password", "482913", { name: "Léa Vernay", minutes: 5 });
    expect(mail.subject).toBe("Réinitialiser votre mot de passe Intothepool");
    expect(mail.text).toContain("Bonjour Léa,");
    expect(mail.text).toContain("482913");
    expect(mail.text).toContain("valable 5 minutes");
    expect(mail.html).toContain("482913");
  });

  it("n'utilise pas une adresse e-mail comme prénom, et échappe le HTML", () => {
    const mail = otpEmail("email-verification", "<b>1</b>", { name: "lea@exemple.fr" });
    expect(mail.text).toContain("Bonjour,");
    expect(mail.html).not.toContain("<b>1</b>");
  });

  it("calcule la durée restante", () => {
    const now = new Date("2026-12-01T12:00:00Z");
    expect(minutesLeft("2026-12-01T12:05:00Z", now)).toBe(5);
    expect(minutesLeft("2026-12-01T11:00:00Z", now)).toBeNull();
    expect(minutesLeft(undefined, now)).toBeNull();
  });
});
