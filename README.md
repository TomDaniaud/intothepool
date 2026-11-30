# Intothepool

Engagements, séries, résultats et analyses de natation à partir des données publiques FFN
(LiveFFN, Extranat).

- **Consultation ouverte**, sans compte.
- **Analyses premium**, derrière authentification.

## Structure

| Dossier         | Rôle                                                                                                                                                                          |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/ffn`  | Librairie indépendante : récupération et parsing LiveFFN / Extranat, modèles typés. Sans état, sans base, sans notion de premium. Destinée à être publiée pour la communauté. |
| `packages/core` | Couche métier : synchro FFN → base (Postgres/Drizzle), fusion des sources, règles d'accès public/premium.                                                                     |
| `apps/web`      | Application Next.js : UI et routes API. N'appelle que `core`.                                                                                                                 |

`packages/ffn` ne doit rien importer du reste du projet : `pnpm check:boundary` le vérifie en CI.

## Démarrer

```bash
pnpm install
cp .env.example .env   # renseigner DATABASE_URL (Neon)
pnpm dev
```

## Commandes

| Commande                                      | Effet                                                                                                 |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `pnpm dev`                                    | Lance l'app web                                                                                       |
| `pnpm dev:https`                              | Lance l'app en HTTPS local (requis pour se connecter avec Safari : le cookie de session est `Secure`) |
| `pnpm lint`                                   | Biome (lint + format)                                                                                 |
| `pnpm typecheck`                              | TypeScript sur tous les paquets                                                                       |
| `pnpm test`                                   | Vitest sur tous les paquets                                                                           |
| `pnpm check:boundary`                         | Vérifie l'indépendance de `packages/ffn`                                                              |
| `pnpm verify`                                 | Tout ce qui précède + build                                                                           |
| `pnpm --filter @intothepool/core db:generate` | Génère une migration depuis le schéma                                                                 |
| `pnpm --filter @intothepool/core db:migrate`  | Applique les migrations                                                                               |

## Nouveautés

La page `/nouveautes` liste les mises à jour de l'app. **Chaque PR visible pour l'utilisateur ajoute son entrée ici :** [`apps/web/src/lib/changelog.ts`](apps/web/src/lib/changelog.ts), en tête de liste, en langage utilisateur (pas de jargon ni de numéro de PR).
