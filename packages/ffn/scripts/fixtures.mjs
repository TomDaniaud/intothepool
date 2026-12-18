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
const OUT_ROOT = join(root, "test/fixtures");
const BASE = "https://www.liveffn.com/cgi-bin";
const EXTRANAT = "https://ffn.extranat.fr/webffn";
const USER_AGENT = "ffn-client/0.1.0 (fixtures)";

/** Pages de référence : chacune couvre une forme de page ou un cas limite */
const FIXTURES = {
  "liveffn/competitions-live.html": `${BASE}/liste_live.php`,
  "liveffn/competitions-finished.html": `${BASE}/liste_live.php?page=recemment_termine`,
  // Championnats régionaux sur 3 jours : finales A/B par catégorie d'âge, finales non encore publiées
  "liveffn/participants.html": `${BASE}/startlist.php?competition=95053&langue=fra&go=detail&action=participant`,
  "liveffn/structures.html": `${BASE}/startlist.php?competition=95053&langue=fra&go=detail&action=structure`,
  "liveffn/swimmer-entries.html": `${BASE}/startlist.php?competition=95053&langue=fra&go=detail&action=participant&iuf=2898105`,
  "liveffn/programme.html": `${BASE}/programme.php?competition=95053&langue=fra`,
  // Programme détaillé pas encore publié : alerte d'information, la compétition reste ouverte
  "liveffn/programme-not-published.html": `${BASE}/programme.php?competition=95224&langue=fra`,
  "liveffn/heats.html": `${BASE}/programme.php?competition=95053&langue=fra&cat_id=0&epr_id=3&typ_id=60&num_epreuve=0`,
  // Piscine aux couloirs numérotés à partir de 0
  "liveffn/heats-lane-zero.html": `${BASE}/programme.php?competition=95431&langue=fra&cat_id=681702&epr_id=13&typ_id=60&num_epreuve=5`,
  "liveffn/results-index.html": `${BASE}/resultats.php?competition=95053&langue=fra&go=epreuve`,
  "liveffn/results-individual.html": `${BASE}/resultats.php?competition=95053&langue=fra&go=epreuve&epreuve=3`,
  // Interclubs : relais
  "liveffn/swimmer-entries-relay.html": `${BASE}/startlist.php?competition=95039&langue=fra&go=detail&action=participant&iuf=2758097`,
  "liveffn/heats-relay.html": `${BASE}/programme.php?competition=95039&langue=fra&cat_id=0&epr_id=46&typ_id=60&num_epreuve=24`,
  "liveffn/results-relay.html": `${BASE}/resultats.php?competition=95039&langue=fra&go=epreuve&epreuve=46`,
  // Meeting national : hors-concours, nageurs étrangers (IUF négatif, ban_id), forfaits
  "liveffn/results-hors-concours.html": `${BASE}/resultats.php?competition=94548&langue=fra&go=epreuve&epreuve=1`,
  "liveffn/results-forfeits.html": `${BASE}/resultats.php?competition=94548&langue=fra&go=epreuve&epreuve=83`,
  // Extranat : nageurs adultes et publics (anonymisés quand même) ; un homme, une femme
  "extranat/search.json": `${EXTRANAT}/_recherche.php?go=ind&idrch=manaudou`,
  "extranat/search-empty.json": `${EXTRANAT}/_recherche.php?go=ind&idrch=zzzqqxw`,
  "extranat/swimmer-best.html": `${EXTRANAT}/nat_recherche.php?idact=nat&idrch_id=158014`,
  "extranat/performances-50.html": `${EXTRANAT}/nat_recherche.php?idact=nat&idrch_id=158014&idopt=prf&idbas=50`,
  "extranat/performances-25-female.html": `${EXTRANAT}/nat_recherche.php?idact=nat&idrch_id=LAURE_IUF&idopt=prf&idbas=25`,
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Même décodage que le client HTTP de la librairie (charset annoncé, sinon UTF-8) */
function decode(buffer, contentType) {
  const charset = contentType?.match(/charset=["']?([\w-]+)/i)?.[1] ?? "utf-8";
  try {
    return new TextDecoder(charset).decode(buffer);
  } catch {
    return new TextDecoder("utf-8").decode(buffer);
  }
}

async function capture() {
  const only = process.argv[3];
  const replacements = {};
  for (const [name, template] of Object.entries(FIXTURES)) {
    if (only && !name.startsWith(only)) continue;
    const url = template.replace(/[A-Z]+_IUF/, (k) => replacements[k] ?? k);
    const response = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
    if (!response.ok) throw new Error(`${name} : HTTP ${response.status}`);
    const body = decode(await response.arrayBuffer(), response.headers.get("content-type"));
    mkdirSync(dirname(join(RAW_DIR, name)), { recursive: true });
    writeFileSync(join(RAW_DIR, name), body);
    if (name === "extranat/search.json") {
      const laure = JSON.parse(body).find((s) => /laure/i.test(s.ind));
      if (laure) replacements.LAURE_IUF = laure.iuf;
    }
    console.log(`✓ ${name}`);
    await sleep(2000);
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
  // Extranat : JSON de recherche ("ind":"NOM Prénom (1990) …") et en-tête de fiche (<h5>NOM Prénom (1990))
  for (const m of html.matchAll(/"ind":"([^"(]+?)\s*\(/g)) found.add(m[1].trim());
  for (const m of html.matchAll(/<h5[^>]*>\s*([^<(]+?)\s*\(\d{4}\)/g)) found.add(m[1].trim());
  return [...found].filter((n) => n.length > 0);
}

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function anonymize() {
  if (!existsSync(RAW_DIR)) throw new Error("Lancez d'abord : node scripts/fixtures.mjs capture");
  const anon = makeAnonymizer();
  const files = ["liveffn", "extranat"].flatMap((dir) =>
    existsSync(join(RAW_DIR, dir))
      ? readdirSync(join(RAW_DIR, dir))
          .filter((f) => /\.(html|json)$/.test(f))
          .map((f) => `${dir}/${f}`)
      : [],
  );
  const pages = Object.fromEntries(files.map((f) => [f, readFileSync(join(RAW_DIR, f), "utf8")]));

  // 1. Dictionnaire global (une même personne a le même faux nom dans toutes les pages)
  for (const html of Object.values(pages)) for (const n of collectNames(html)) anon.fakeName(n);
  const realNames = [...anon.names.keys()].sort((a, b) => b.length - a.length);
  const namePattern = new RegExp(
    // Précédé de ">", d'un espace ou d'un guillemet (JSON Extranat), suivi de "<" ou "(" (année)
    `(?<=[>\\s"])(${realNames.map(escapeRegExp).join("|")})(?=\\s*[<(])`,
    "g",
  );

  for (const [file, html] of Object.entries(pages)) {
    let out = html
      .replace(/iuf=(-?\d+)/g, (_, iuf) => `iuf=${anon.fakeIuf(iuf)}`)
      .replace(/"iuf":"(-?\d+)"/g, (_, iuf) => `"iuf":"${anon.fakeIuf(iuf)}"`)
      .replace(/(id(?:rch_id|iuf)"\s+value=")(\d+)/g, (_, pre, iuf) => `${pre}${anon.fakeIuf(iuf)}`)
      .replace(/idrch_id=(\d+)/g, (_, iuf) => `idrch_id=${anon.fakeIuf(iuf)}`)
      .replace(/\[(\d{5,8})\]/g, (_, iuf) => `[${anon.fakeIuf(iuf)}]`)
      .replace(namePattern, (name) => anon.names.get(name) ?? name);

    // 2. Contrôle de fuite : aucun nom réel ne doit subsister
    const leaks = realNames.filter((n) => n.length >= 6 && out.includes(n));
    if (leaks.length > 0) throw new Error(`${file} : ${leaks.length} nom(s) non anonymisé(s)`);

    if (file.endsWith(".html")) {
      out = `<!-- Fixture anonymisée (noms et IUF fictifs). Générée par scripts/fixtures.mjs -->\n${out}`;
    }
    mkdirSync(dirname(join(OUT_ROOT, file)), { recursive: true });
    writeFileSync(join(OUT_ROOT, file), out);
    console.log(`✓ ${file}`);
  }
  console.log(`${anon.names.size} noms remplacés`);
}

const command = process.argv[2];
if (command === "capture") await capture();
else if (command === "anonymize") anonymize();
else console.log("Usage : node scripts/fixtures.mjs <capture|anonymize>");
