// Équilibre et effort : comment le poids du grimpeur se répartit sur ses appuis,
// et combien chaque membre doit forcer selon la prise qu'il tient.

import type { TypePrise } from './prises';
import { MEMBRES, type Appuis, type Membre, type Point, type Posture } from './grimpeur';

/** Tenue d'une prise (1 = parfaite). Une main et un pied ne tiennent pas pareil. */
export const TENUE: Record<TypePrise, { main: number; pied: number }> = {
  bac: { main: 1.0, pied: 1.0 },
  pince: { main: 0.6, pied: 0.6 },
  plat: { main: 0.45, pied: 0.65 },
  reglette: { main: 0.35, pied: 0.8 },
};

export const REGLAGES = {
  partPiedsMax: 0.65, // sur un mur vertical bien placé, les pieds portent ~65 % du poids
  margeDesequilibre: 60, // px hors des pieds pour que tout le poids bascule sur les mains
  bascule: 5, // px hors de tous les appuis : on pivote et on tombe
  poidsPieds: 0.3, // un pied fatigue bien moins qu'une main
};

export type Etat = 'stable' | 'limite' | 'bascule';

export interface Bilan {
  centre: Point;
  /** Part du poids portée par chaque membre (somme = 1). */
  parts: Partial<Record<Membre, number>>;
  /** Effort de chaque membre : sa part divisée par la tenue de sa prise. */
  charges: Partial<Record<Membre, number>>;
  /** Effort total, surtout dans les bras. */
  effort: number;
  etat: Etat;
  /** Zone couverte par les pieds, en x. */
  zonePieds: [number, number] | null;
}

const estMain = (m: Membre) => m === 'mainG' || m === 'mainD';

/** Centre de gravité : un peu au-dessus du bassin, vers les épaules. */
export function centreGravite(posture: Posture): Point {
  const { bassin, epaules } = posture;
  return {
    x: bassin.x + (epaules.x - bassin.x) * 0.35,
    y: bassin.y + (epaules.y - bassin.y) * 0.35,
  };
}

/** Distance horizontale de x en dehors de [min, max] (0 si dedans). */
function horsDe(x: number, min: number, max: number): number {
  return x < min ? min - x : x > max ? x - max : 0;
}

/** Répartit une part de poids entre 1 ou 2 appuis, comme sur un levier. */
function levier(membres: Membre[], appuis: Appuis, cx: number, part: number, parts: Partial<Record<Membre, number>>) {
  if (membres.length === 0) return;
  if (membres.length === 1) {
    parts[membres[0]] = part;
    return;
  }
  const [a, b] =
    appuis[membres[0]].x <= appuis[membres[1]].x ? [membres[0], membres[1]] : [membres[1], membres[0]];
  const xa = appuis[a].x;
  const xb = appuis[b].x;
  if (xb - xa < 1) {
    parts[a] = part / 2;
    parts[b] = part / 2;
    return;
  }
  const t = Math.min(Math.max((cx - xa) / (xb - xa), 0), 1);
  parts[a] = part * (1 - t);
  parts[b] = part * t;
}

/**
 * Bilan d'une position.
 * @param actifs les membres posés (on en retire un quand il bouge)
 */
export function bilan(
  posture: Posture,
  appuis: Appuis,
  types: Record<Membre, TypePrise>,
  actifs: Membre[] = MEMBRES,
): Bilan {
  const centre = centreGravite(posture);
  const mains = actifs.filter(estMain);
  const pieds = actifs.filter((m) => !estMain(m));
  const xs = (ms: Membre[]) => ms.map((m) => appuis[m].x);

  // Hors de tous les appuis : la « porte » s'ouvre, on pivote
  const tous = xs(actifs);
  const dehors = horsDe(centre.x, Math.min(...tous), Math.max(...tous));

  let partPieds = 0;
  let zonePieds: [number, number] | null = null;
  let ecart = 0;
  if (pieds.length > 0) {
    zonePieds = [Math.min(...xs(pieds)), Math.max(...xs(pieds))];
    ecart = horsDe(centre.x, zonePieds[0], zonePieds[1]);
    const base = pieds.length === 2 ? REGLAGES.partPiedsMax : REGLAGES.partPiedsMax * 0.75;
    const transfert = Math.min(ecart / REGLAGES.margeDesequilibre, 1);
    partPieds = base * (1 - 0.7 * transfert);
  }
  if (mains.length === 0) partPieds = 1;

  const parts: Partial<Record<Membre, number>> = {};
  levier(pieds, appuis, centre.x, partPieds, parts);
  levier(mains, appuis, centre.x, 1 - partPieds, parts);

  // Une seule main, ou le corps décalé hors des mains : il faut en plus lutter contre la rotation
  const torsion = mains.length === 1 || (mains.length === 2 && horsDe(centre.x, ...minMax(xs(mains))) > 0) ? 1.3 : 1;

  const charges: Partial<Record<Membre, number>> = {};
  let effort = 0;
  for (const m of actifs) {
    const tenue = estMain(m) ? TENUE[types[m]].main : TENUE[types[m]].pied;
    const c = ((parts[m] ?? 0) / tenue) * (estMain(m) ? torsion : 1);
    charges[m] = c;
    effort += estMain(m) ? c : c * REGLAGES.poidsPieds;
  }

  const etat: Etat = dehors > REGLAGES.bascule || mains.length === 0 ? 'bascule' : ecart > 0 ? 'limite' : 'stable';
  return { centre, parts, charges, effort, etat, zonePieds };
}

function minMax(v: number[]): [number, number] {
  return [Math.min(...v), Math.max(...v)];
}
