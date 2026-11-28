# @intothepool/ffn

Client TypeScript pour les données **publiques** de natation de la FFN
(LiveFFN, Extranat) : récupération, parsing et modèles typés.

> Statut : en construction (phase 0). L'API peut changer.

## Principes

- **Sans état** : aucune base de données, aucune notion d'utilisateur ou de premium.
- **Polie envers la source** : concurrence limitée, délai entre requêtes,
  fusion des requêtes identiques, timeout et retry avec backoff.
- **Typée et validée** : les parseurs renvoient des modèles métier validés ;
  si le HTML change, l'erreur `SOURCE_CHANGED` le signale au lieu de renvoyer des données fausses.
- **Indépendante** : ne dépend d'aucun autre paquet du projet (vérifié en CI).

## Usage

```ts
import { createHttpClient } from "@intothepool/ffn";

const http = createHttpClient({
  userAgent: "mon-app/1.0 (+https://exemple.fr/contact)",
  concurrency: 2,
});
```
