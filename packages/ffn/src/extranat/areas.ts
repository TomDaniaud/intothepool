/**
 * Régions et départements des classements Extranat (`idreg`, `iddep`), avec leurs identifiants de
 * structure. Aucun identifiant ne sert à la fois à une région et à un département.
 */
export interface RankingArea {
  id: number;
  kind: "region" | "department";
  name: string;
}

export const RANKING_AREAS: readonly RankingArea[] = [
  { id: 3004, kind: "region", name: "Auvergne-Rhône-Alpes" },
  { id: 3003, kind: "region", name: "Bourgogne-Franche-Comté" },
  { id: 1588, kind: "region", name: "Bretagne" },
  { id: 1580, kind: "region", name: "Centre-Val de Loire" },
  { id: 1581, kind: "region", name: "Corse" },
  { id: 3000, kind: "region", name: "Grand Est" },
  { id: 1638, kind: "region", name: "Guadeloupe" },
  { id: 1696, kind: "region", name: "Guyane" },
  { id: 3006, kind: "region", name: "Hauts-de-France" },
  { id: 1592, kind: "region", name: "Île-de-France" },
  { id: 1635, kind: "region", name: "La Réunion" },
  { id: 1634, kind: "region", name: "Martinique" },
  { id: 1584, kind: "region", name: "Normandie" },
  { id: 3002, kind: "region", name: "Nouvelle-Aquitaine" },
  { id: 1636, kind: "region", name: "Nouvelle-Calédonie" },
  { id: 3001, kind: "region", name: "Occitanie" },
  { id: 1597, kind: "region", name: "Pays de la Loire" },
  { id: 3005, kind: "region", name: "Provence-Alpes-Côte d'Azur" },
  { id: 2775, kind: "region", name: "Tahiti" },
  { id: 1600, kind: "department", name: "Ain" },
  { id: 1601, kind: "department", name: "Aisne" },
  { id: 1669, kind: "department", name: "Allier" },
  { id: 1677, kind: "department", name: "Alpes-Maritimes" },
  { id: 1666, kind: "department", name: "Ardennes" },
  { id: 1686, kind: "department", name: "Ariège" },
  { id: 1602, kind: "department", name: "Aube" },
  { id: 1681, kind: "department", name: "Aude" },
  { id: 3467, kind: "department", name: "Aveyron-Lozère" },
  { id: 1668, kind: "department", name: "Bas-Rhin" },
  { id: 1697, kind: "department", name: "Bouches-du-Rhône" },
  { id: 1640, kind: "department", name: "Calvados" },
  { id: 1667, kind: "department", name: "Cantal" },
  { id: 1693, kind: "department", name: "Charente" },
  { id: 1694, kind: "department", name: "Charente-Maritime" },
  { id: 1641, kind: "department", name: "Cher" },
  { id: 1603, kind: "department", name: "Corrèze" },
  { id: 1676, kind: "department", name: "Corse-du-Sud" },
  { id: 1642, kind: "department", name: "Côte-d'Or" },
  { id: 1672, kind: "department", name: "Côtes-d'Armor" },
  { id: 1605, kind: "department", name: "Creuse" },
  { id: 1695, kind: "department", name: "Deux-Sèvres" },
  { id: 1606, kind: "department", name: "Dordogne" },
  { id: 1643, kind: "department", name: "Doubs" },
  { id: 3008, kind: "department", name: "Drôme-Ardèche" },
  { id: 1631, kind: "department", name: "Essonne" },
  { id: 1689, kind: "department", name: "Eure" },
  { id: 1607, kind: "department", name: "Eure-et-Loir" },
  { id: 1644, kind: "department", name: "Finistère" },
  { id: 1608, kind: "department", name: "Gard" },
  { id: 1609, kind: "department", name: "Gers" },
  { id: 1646, kind: "department", name: "Gironde" },
  { id: 1622, kind: "department", name: "Haut-Rhin" },
  { id: 1604, kind: "department", name: "Haute-Corse" },
  { id: 1645, kind: "department", name: "Haute-Garonne" },
  { id: 1649, kind: "department", name: "Haute-Loire" },
  { id: 1651, kind: "department", name: "Haute-Marne" },
  { id: 1623, kind: "department", name: "Haute-Saône" },
  { id: 1678, kind: "department", name: "Haute-Savoie" },
  { id: 1629, kind: "department", name: "Haute-Vienne" },
  { id: 3007, kind: "department", name: "Hautes-Alpes-et-de-Provence" },
  { id: 1621, kind: "department", name: "Hautes-Pyrénées" },
  { id: 1680, kind: "department", name: "Hauts-de-Seine" },
  { id: 1682, kind: "department", name: "Hérault" },
  { id: 1610, kind: "department", name: "Ille-et-Vilaine" },
  { id: 1647, kind: "department", name: "Indre" },
  { id: 1673, kind: "department", name: "Indre-et-Loire" },
  { id: 1611, kind: "department", name: "Isère" },
  { id: 1612, kind: "department", name: "Jura" },
  { id: 1648, kind: "department", name: "Landes" },
  { id: 1674, kind: "department", name: "Loir-et-Cher" },
  { id: 1685, kind: "department", name: "Loire" },
  { id: 1691, kind: "department", name: "Loire-Atlantique" },
  { id: 1613, kind: "department", name: "Loiret" },
  { id: 1687, kind: "department", name: "Lot" },
  { id: 1614, kind: "department", name: "Lot-et-Garonne" },
  { id: 1615, kind: "department", name: "Maine-et-Loire" },
  { id: 1650, kind: "department", name: "Manche" },
  { id: 1675, kind: "department", name: "Marne" },
  { id: 1616, kind: "department", name: "Mayenne" },
  { id: 1652, kind: "department", name: "Meurthe-et-Moselle" },
  { id: 1617, kind: "department", name: "Meuse" },
  { id: 1618, kind: "department", name: "Morbihan" },
  { id: 1653, kind: "department", name: "Moselle" },
  { id: 1670, kind: "department", name: "Nièvre" },
  { id: 1688, kind: "department", name: "Nord" },
  { id: 1619, kind: "department", name: "Oise" },
  { id: 1654, kind: "department", name: "Orne" },
  { id: 1661, kind: "department", name: "Paris" },
  { id: 1655, kind: "department", name: "Pas-de-Calais" },
  { id: 1620, kind: "department", name: "Puy-de-Dôme" },
  { id: 1656, kind: "department", name: "Pyrénées-Atlantiques" },
  { id: 1657, kind: "department", name: "Pyrénées-Orientales" },
  { id: 1658, kind: "department", name: "Rhône" },
  { id: 1659, kind: "department", name: "Saône-et-Loire" },
  { id: 1624, kind: "department", name: "Sarthe" },
  { id: 1660, kind: "department", name: "Savoie" },
  { id: 1698, kind: "department", name: "Seine-et-Marne" },
  { id: 1690, kind: "department", name: "Seine-Maritime" },
  { id: 1665, kind: "department", name: "Seine-Saint-Denis" },
  { id: 1663, kind: "department", name: "Somme" },
  { id: 1625, kind: "department", name: "Tarn" },
  { id: 1664, kind: "department", name: "Tarn-et-Garonne" },
  { id: 1630, kind: "department", name: "Territoire de Belfort" },
  { id: 1633, kind: "department", name: "Val-d'Oise" },
  { id: 1632, kind: "department", name: "Val-de-Marne" },
  { id: 1626, kind: "department", name: "Var" },
  { id: 1627, kind: "department", name: "Vaucluse" },
  { id: 1692, kind: "department", name: "Vendée" },
  { id: 1628, kind: "department", name: "Vienne" },
  { id: 1684, kind: "department", name: "Vosges" },
  { id: 1671, kind: "department", name: "Yonne" },
  { id: 1662, kind: "department", name: "Yvelines" },
];

const byId = new Map(RANKING_AREAS.map((a) => [a.id, a]));
export const rankingArea = (id: number): RankingArea | null => byId.get(id) ?? null;

const plain = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[^a-zA-Z]/g, "")
    .toLowerCase();

/** Zone citée dans une ligne de classement (« AUVERGNE-RHONE-ALPES ») */
export function findRankingArea(
  kind: RankingArea["kind"],
  name: string | null | undefined,
): RankingArea | null {
  if (!name) return null;
  return RANKING_AREAS.find((a) => a.kind === kind && plain(a.name) === plain(name)) ?? null;
}
