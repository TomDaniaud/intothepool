import { describe, expect, it } from "vitest";
import { type Candidate, composeMessages, joinNames } from "../src/notifications/compose";
import {
  allowedAt,
  defaultEnabled,
  NOTIFICATION_TYPES,
  type NotificationPrefs,
  type NotificationType,
  resolveNotifications,
  resolveSelfNotifications,
} from "../src/notifications/types";

const all = (on: boolean) =>
  Object.fromEntries(NOTIFICATION_TYPES.map((t) => [t, on])) as Record<NotificationType, boolean>;

const prefs = (
  followed: Record<NotificationType, boolean>,
  self = all(true),
  swimmerIuf: string | null = null,
): NotificationPrefs => ({ followed, self, swimmerIuf });

// Texte « nage bientôt » : sans prénom pour sa propre fiche, résumé quand ils sont plusieurs
const soonText: Candidate["text"] = (list, who) => ({
  title: who.self ? "50 Dos à 10:59" : `${who.names} ${who.plural ? "nagent" : "nage"} à 10:59`,
  body: list.length > 1 ? "50 Dos" : "50 Dos · série 4",
});

const candidate = (extra: Partial<Candidate>): Candidate => ({
  type: "soon",
  key: "k1",
  users: ["u1"],
  iuf: "1",
  name: "Titouan",
  gender: "M",
  competitionId: "c1",
  url: "/nageur/1/c1",
  text: soonText,
  ...extra,
});

describe("réglages par profil", () => {
  it("un nageur reçoit tout, un visiteur le programme, la veille et les résultats", () => {
    expect(defaultEnabled("heats", "swimmer")).toBe(true);
    expect(defaultEnabled("heats", "visitor")).toBe(false);
    expect(defaultEnabled("soon", null)).toBe(false);
    for (const t of ["programme", "eve", "result", "official"] as const) {
      expect(defaultEnabled(t, "visitor")).toBe(true);
    }
  });

  it("un choix explicite l'emporte sur le profil", () => {
    const r = resolveNotifications("visitor", { soon: true, result: false });
    expect(r.soon).toBe(true);
    expect(r.result).toBe(false);
    expect(r.programme).toBe(true);
  });

  it("sa propre fiche : tout est activé tant qu'on n'a rien coupé", () => {
    const r = resolveSelfNotifications({ "self:soon": false, soon: true, heats: false });
    expect(r.soon).toBe(false);
    expect(r.heats).toBe(true);
  });

  it("heures calmes : seuls résultats et qualifications passent", () => {
    expect(allowedAt("programme", 23)).toBe(false);
    expect(allowedAt("result", 23)).toBe(true);
    expect(allowedAt("programme", 7)).toBe(true);
  });
});

describe("composeMessages", () => {
  it("regroupe deux nageurs du même départ en un message", () => {
    const group = { key: "c1|1000", url: "/mes-nageurs" };
    const out = composeMessages(
      [candidate({ key: "a", group }), candidate({ key: "b", iuf: "2", name: "Younes", group })],
      new Map([["u1", prefs(all(true))]]),
      10,
    );
    expect(out).toHaveLength(1);
    expect(out[0]?.keys).toEqual(["a", "b"]);
    expect(out[0]?.message.title).toBe("Titouan et Younes nagent à 10:59");
    expect(out[0]?.message.body).toBe("50 Dos");
    expect(out[0]?.message.url).toBe("/mes-nageurs");
  });

  it("sa propre fiche : pas de prénom", () => {
    const settings = new Map([["u1", prefs(all(true), all(true), "1")]]);
    const [own] = composeMessages([candidate({})], settings, 10);
    expect(own?.message.title).toBe("50 Dos à 10:59");
    const [other] = composeMessages([candidate({ iuf: "2" })], settings, 10);
    expect(other?.message.title).toBe("Titouan nage à 10:59");
  });

  it("respecte les réglages et les heures calmes", () => {
    const settings = new Map([["u1", prefs({ ...all(true), soon: false })]]);
    expect(composeMessages([candidate({})], settings, 10)).toHaveLength(0);
    expect(composeMessages([candidate({ type: "programme" })], settings, 23)).toHaveLength(0);
    expect(composeMessages([candidate({ type: "result" })], settings, 23)).toHaveLength(1);
  });

  it("sa propre fiche suit les réglages « Mes courses », les suivis les leurs", () => {
    // Compte nageur (fiche 1) : « nage bientôt » coupé pour lui, gardé pour ses suivis
    const settings = new Map([["u1", prefs(all(true), { ...all(true), soon: false }, "1")]]);
    expect(composeMessages([candidate({ iuf: "1" })], settings, 10)).toHaveLength(0);
    expect(composeMessages([candidate({ iuf: "2" })], settings, 10)).toHaveLength(1);
  });
});

describe("joinNames", () => {
  it("liste lisible", () => {
    expect(joinNames(["Léa"])).toBe("Léa");
    expect(joinNames(["Léa", "Tom"])).toBe("Léa et Tom");
    expect(joinNames(["Léa", "Tom", "Ana", "Léa"])).toBe("Léa et 2 autres nageurs");
  });
});

describe("parisHour", async () => {
  const { parisHour } = await import("../src/sync/notify");
  it("heure de Paris en nombre", () => {
    expect(parisHour(new Date("2026-11-29T08:20:00Z"))).toBe(9);
    expect(parisHour(new Date("2026-11-29T23:30:00Z"))).toBe(0);
  });
});
