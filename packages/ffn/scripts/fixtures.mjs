/**
 * Fixtures LiveFFN : capture de vraies pages puis anonymisation.
 *
 *   node scripts/fixtures.mjs capture    → télécharge les pages dans test/fixtures/.raw (ignoré par git)
 *   node scripts/fixtures.mjs anonymize  → écrit les versions anonymisées dans test/fixtures/liveffn
 *
 * Les pages contiennent des noms de nageurs, souvent mineurs : seules les versions
 * anonymisées (noms et IUF remplacés de façon déterministe) sont commitées.
 * Les clubs, années de naissance, temps et compétitions sont des données sportives conservées.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const RAW_DIR = join(root, "test/fixtures/.raw");
const OUT_DIR = join(root, "test/fixtures/liveffn");
const BASE = "https://www.liveffn.com/cgi-bin";
const USER_AGENT = "ffn-client/0.1.0 (fixtures)";

/** Pages de référence : chacune couvre une forme de page ou un cas limite */
const FIXTURES = {
  "competitions-live.html": `${BASE}/liste_live.php`,
  "competitions-finished.html": `${BASE}/liste_live.php?page=recemment_termine`,
  // Championnats régionaux sur 3 jours : finales A/B par catégorie d'âge, finales non encore publiées
  "participants.html": `${BASE}/startlist.php?competition=95053&langue=fra&go=detail&action=participant`,
  "structures.html": `${BASE}/startlist.php?competition=95053&langue=fra&go=detail&action=structure`,
  "swimmer-entries.html": `${BASE}/startlist.php?competition=95053&langue=fra&go=detail&action=participant&iuf=2898105`,
  "programme.html": `${BASE}/programme.php?competition=95053&langue=fra`,
  "heats.html": `${BASE}/programme.php?competition=95053&langue=fra&cat_id=0&epr_id=3&typ_id=60&num_epreuve=0`,
  "results-index.html": `${BASE}/resultats.php?competition=95053&langue=fra&go=epreuve`,
  "results-individual.html": `${BASE}/resultats.php?competition=95053&langue=fra&go=epreuve&epreuve=3`,
  // Interclubs : relais
  "swimmer-entries-relay.html": `${BASE}/startlist.php?competition=95039&langue=fra&go=detail&action=participant&iuf=2758097`,
  "heats-relay.html": `${BASE}/programme.php?competition=95039&langue=fra&cat_id=0&epr_id=46&typ_id=60&num_epreuve=24`,
  "results-relay.html": `${BASE}/resultats.php?competition=95039&langue=fra&go=epreuve&epreuve=46`,
  // Meeting national : hors-concours, nageurs étrangers (IUF négatif, ban_id), forfaits
  "results-hors-concours.html": `${BASE}/resultats.php?competition=94548&langue=fra&go=epreuve&epreuve=1`,
  "results-forfeits.html": `${BASE}/resultats.php?competition=94548&langue=fra&go=epreuve&epreuve=83`,
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function capture() {
  mkdirSync(RAW_DIR, { recursive: true });
  for (const [name, url] of Object.entries(FIXTURES)) {
    const response = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
    if (!response.ok) throw new Error(`${name} : HTTP ${response.status}`);
    // .text() décode en UTF-8 avec remplacement, comme le fera le client HTTP de la librairie
    writeFileSync(join(RAW_DIR, name), await response.text());
    console.log(`✓ ${name}`);
    await sleep(800);
  }
}

// ---------------------------------------------------------------------------
// Anonymisation
// ---------------------------------------------------------------------------

// Noms de famille volontairement fictifs (thème piscine) : aucune confusion possible avec un vrai nageur
const LAST_NAMES = [
  "NAGEUR",
  "BASSIN",
  "COULOIR",
  "PLONGEON",
  "CHRONO",
  "VIRAGE",
  "BOUEE",
  "PALME",
  "LIGNEDEAU",
  "PLOTDEPART",
  "CROLLEUR",
  "DOSSISTE",
  "BRASSEUR",
  "PAPILLONNE",
  "RELAYEUR",
  "SPRINTEUR",
  "FONDEUR",
  "GRANDBAIN",
  "PETITBAIN",
  "TREMPLIN",
  "VESTIAIRE",
  "MAILLOT",
  "LUNETTE",
  "BONNETBLEU",
  "PULLBUOY",
  "PLANCHETTE",
  "TUBA",
  "CULBUTE",
  "COULEE",
  "BATTEMENT",
  "ONDULATION",
  "GLISSE",
];
const FIRST_NAMES = [
  "Alix",
  "Basile",
  "Camille",
  "Dorian",
  "Elsa",
  "Félix",
  "Gaëlle",
  "Hugo",
  "Inès",
  "Jules",
  "Katia",
  "Léo",
  "Maëlys",
  "Noé",
  "Océane",
  "Paul",
  "Rose",
  "Simon",
  "Tess",
  "Ugo",
  "Valentine",
  "William",
  "Yanis",
  "Zoé",
  "Anaïs",
  "Bastien",
  "Clara",
  "Damien",
];

const hash = (value) => createHash("sha256").update(value).digest();

function makeAnonymizer() {
  const names = new Map();
  const ifus = new Map();
  const usedNames = new Set();

  function fakeName(real) {
    const existing = names.get(real);
    if (existing) return existing;
    const h = hash(real);
    const last = LAST_NAMES[h[0] % LAST_NAMES.length];
    const first = FIRST_NAMES[h[1] % FIRST_NAMES.length];
    let candidate = `${last} ${first}`;
    for (let i = 2; usedNames.has(candidate); i++) candidate = `${last}-${i} ${first}`;
    usedNames.add(candidate);
    names.set(real, candidate);
    return candidate;
  }

  function fakeIuf(real) {
    const existing = ifus.get(real);
    if (existing) return existing;
    const negative = real.startsWith("-");
    const fake = `${negative ? "-" : ""}${9_000_000 + ifus.size + 1}`;
    ifus.set(real, fake);
    return fake;
  }

  return { names, fakeName, fakeIuf };
}

/** Repère les noms de personnes dans une page (liens nageur, en-tête de fiche, lignes de séries) */
function collectNames(html) {
  const found = new Set();
  for (const m of html.matchAll(/iuf=-?\d+"[^>]*>([^<]+)<\/a>/g)) found.add(m[1].trim());
  for (const m of html.matchAll(/class="resStructureIndividu\d">([^(<]+)\(/g))
    found.add(m[1].trim());
  for (const m of html.matchAll(
    /<tr class="survol\s*">\s*<td>(?:<img[^>]*>)?<\/td>\s*<td>([^<]+)<\/td>/g,
  )) {
    found.add(m[1].trim());
  }
  return [...found].filter((n) => n.length > 0);
}

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function anonymize() {
  if (!existsSync(RAW_DIR)) throw new Error("Lancez d'abord : node scripts/fixtures.mjs capture");
  mkdirSync(OUT_DIR, { recursive: true });
  const anon = makeAnonymizer();
  const files = readdirSync(RAW_DIR).filter((f) => f.endsWith(".html"));
  const pages = Object.fromEntries(files.map((f) => [f, readFileSync(join(RAW_DIR, f), "utf8")]));

  // 1. Dictionnaire global (une même personne a le même faux nom dans toutes les pages)
  for (const html of Object.values(pages)) for (const n of collectNames(html)) anon.fakeName(n);
  const realNames = [...anon.names.keys()].sort((a, b) => b.length - a.length);
  const namePattern = new RegExp(
    `(?<=[>\\s])(${realNames.map(escapeRegExp).join("|")})(?=\\s*[<(])`,
    "g",
  );

  for (const [file, html] of Object.entries(pages)) {
    let out = html
      .replace(/iuf=(-?\d+)/g, (_, iuf) => `iuf=${anon.fakeIuf(iuf)}`)
      .replace(namePattern, (name) => anon.names.get(name) ?? name);

    // 2. Contrôle de fuite : aucun nom réel ne doit subsister
    const leaks = realNames.filter((n) => n.length >= 6 && out.includes(n));
    if (leaks.length > 0) throw new Error(`${file} : ${leaks.length} nom(s) non anonymisé(s)`);

    out = `<!-- Fixture anonymisée (noms et IUF fictifs). Générée par scripts/fixtures.mjs -->\n${out}`;
    writeFileSync(join(OUT_DIR, file), out);
    console.log(`✓ ${file}`);
  }
  console.log(`${anon.names.size} noms remplacés`);
}

const command = process.argv[2];
if (command === "capture") await capture();
else if (command === "anonymize") anonymize();
else console.log("Usage : node scripts/fixtures.mjs <capture|anonymize>");
