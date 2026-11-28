# @intothepool/ffn

Client TypeScript pour les données **publiques** de natation de la FFN
(LiveFFN et Extranat) : récupération, parsing et modèles typés.

> Statut : en construction. L'API peut encore changer.

## Principes

- **Sans état** : aucune base de données, aucune notion d'utilisateur ou de premium.
- **Polie envers la source** : une seule file d'attente pour toutes les requêtes
  (concurrence limitée, délai entre requêtes), fusion des requêtes identiques,
  timeout et retry avec backoff sur les erreurs transitoires uniquement.
- **Typée et validée** : chaque parseur valide sa sortie (Zod). Si la page change,
  l'erreur `SOURCE_CHANGED` le signale au lieu de renvoyer des données fausses.
- **Indépendante** : ne dépend d'aucun autre paquet du projet (vérifié en CI).

## Usage

```ts
import { createFfnClient } from "@intothepool/ffn";

const { liveffn } = createFfnClient({
  userAgent: "mon-app/1.0 (+https://exemple.fr/contact)",
});

const competitions = await liveffn.listCompetitions();
const programme = await liveffn.getProgramme("95053");
const results = await liveffn.getResults("95053", "3"); // séries, finales, passages, relais
```

| Méthode                                             | Contenu                                                           |
| --------------------------------------------------- | ----------------------------------------------------------------- |
| `listCompetitions()` / `listFinishedCompetitions()` | Compétitions en cours et à venir / récemment terminées            |
| `getParticipants(id)`                               | Nageurs inscrits : IUF, nom, année, nationalité, club             |
| `getStructures(id)`                                 | Clubs : numéro FFN, région                                        |
| `getProgramme(id)`                                  | Réunions et tours (séries, finales par catégorie), publiés ou non |
| `getHeats(id, heatsRef)`                            | Composition des séries : couloirs, relayeurs                      |
| `getSwimmerEntries(id, iuf, { year })`              | Engagements d'un nageur, position en relais                       |
| `getResultsIndex(id)` / `getResults(id, eventId)`   | Épreuves avec résultats / résultats complets                      |

## Conventions

- Temps en **centièmes de seconde** (`timeCs`), dates `YYYY-MM-DD`, heures `HH:MM`.
- Passages : `cumulativeCs` (temps cumulé) et `lapCs` (temps du 50 m).
- Équipes étrangères : identifiant de structure préfixé par `ban:`.
- Résultats : l'IUF peut être `null` (LiveFFN ne le publie pas sur certaines
  compétitions, ex. Maîtres) ; rapprocher alors par nom, année et club.

- Encodage : chaque réponse est décodée selon le charset annoncé (l'API de recherche
  d'Extranat répond en ISO-8859-1, les pages en UTF-8).

## Erreurs

Toutes les erreurs sont des `FfnError` avec un `code` :
`NETWORK`, `TIMEOUT`, `HTTP`, `BLOCKED`, `NOT_FOUND`, `COMPETITION_CLOSED`, `SOURCE_CHANGED`.

## Tests

- `pnpm test` : parseurs testés sur des pages LiveFFN réelles **anonymisées**
  (`test/fixtures`, régénérées par `node scripts/fixtures.mjs capture && node scripts/fixtures.mjs anonymize`).
- `pnpm test:live` : test de fumée contre le vrai LiveFFN, pour détecter un changement de la source.
