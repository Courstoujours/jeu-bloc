// Équilibre et effort : comment le poids du grimpeur se répartit sur ses appuis,
// et combien chaque membre doit forcer selon la prise qu'il tient.

import type { Prise } from './prises';
import { MEMBRES, attache, longueur, type Appuis, type Membre, type Point, type Posture } from './grimpeur';


export const REGLAGES = {
  partPiedsMax: 0.72, // pieds bien sous les hanches, sur un mur vertical : ~70 % du poids
  margeDesequilibre: 60, // px hors des pieds pour que tout le poids bascule sur les mains
  bascule: 5, // px hors de tous les appuis : on pivote et on tombe
  poidsPieds: 0.3, // un pied fatigue bien moins qu'une main
  brasTendu: 0.9, // au-delà de 90 % de sa longueur, le bras est « tendu » : il tient sur le squelette
  coutBrasPlie: 1.6, // bras complètement plié : l'effort de la main est multiplié par ~2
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
 * @param types la prise tenue par chaque membre (pour sa préhension)
 * @param actifs les membres posés (on en retire un quand il bouge)
 */
export function bilan(
  posture: Posture,
  appuis: Appuis,
  types: Record<Membre, Prise>,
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
    partPieds = base * (1 - 0.7 * transfert) * facteurPieds(pieds, posture, appuis, types);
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
    const tenue = estMain(m) ? types[m].main : types[m].pied;
    const c = ((parts[m] ?? 0) / tenue) * (estMain(m) ? torsion * facteurBras(m, posture, appuis) : 1);
    charges[m] = c;
    effort += estMain(m) ? c : c * REGLAGES.poidsPieds;
  }

  // « bascule » = on pivote : ça coûte beaucoup de force, mais ce n'est plus une chute directe
  const etat: Etat = dehors > REGLAGES.bascule || mains.length === 0 ? 'bascule' : ecart > 0 ? 'limite' : 'stable';
  return { centre, parts, charges, effort, etat, zonePieds };
}

/**
 * Un pied porte bien quand il est sous la hanche (jambe qui pousse vers le haut),
 * moins quand il est très sur le côté. Plus haut que la hanche, il sert de crochet
 * (talon ou pointe) : il porte encore beaucoup sur une bonne prise, peu sur une mauvaise.
 */
function facteurPieds(pieds: Membre[], posture: Posture, appuis: Appuis, types: Record<Membre, Prise>): number {
  let total = 0;
  for (const m of pieds) {
    const h = attache(m, posture);
    const d = Math.hypot(appuis[m].x - h.x, appuis[m].y - h.y) || 1;
    const cos = (appuis[m].y - h.y) / d; // 1 = pied juste sous la hanche, -1 = au-dessus
    const pousse = Math.min(Math.max(0.4 + 0.6 * cos, 0.2), 1);
    const crochet = 0.2 + 0.6 * types[m].main; // un talon accroche comme une main : bon sur un bac, pas sur une réglette
    total += cos >= 0 ? pousse : Math.max(pousse, crochet);
  }
  return total / pieds.length;
}

/** Bras plié : on tient avec les muscles au lieu de pendre sur le squelette. */
export function facteurBras(m: Membre, posture: Posture, appuis: Appuis): number {
  const e = attache(m, posture);
  const extension = Math.hypot(appuis[m].x - e.x, appuis[m].y - e.y) / longueur(m);
  return 1 + REGLAGES.coutBrasPlie * Math.max(0, REGLAGES.brasTendu - extension);
}

function minMax(v: number[]): [number, number] {
  return [Math.min(...v), Math.max(...v)];
}

// Réglages de la jauge de force (en points par seconde, sur 100)
export const FORCE = {
  seuilRepos: 1.0, // en dessous de cet effort, on récupère
  perte: 2, // points perdus par seconde et par unité d'effort au-dessus du seuil
  recuperation: 15, // points regagnés par seconde et par unité d'effort sous le seuil
  perteBascule: 4, // quand on pivote, les bras s'épuisent vite (mais on ne tombe qu'à force nulle)
  coutMouvement: 1.5, // un mouvement coûte cet effort × l'effort sur 3 appuis
};

/** Force perdue pour un mouvement : moins cher si on s'est bien placé sur les 3 autres appuis. */
export function coutMouvement(sur3: Bilan): number {
  // Décalé : 50 % plus cher. Hors de tous les appuis (on pivote) : deux fois plus cher.
  const facteur = sur3.etat === 'bascule' ? 2 : sur3.etat === 'limite' ? 1.5 : 1;
  return FORCE.coutMouvement * sur3.effort * facteur;
}

/** Variation de force pendant dt secondes dans une position donnée. */
export function variationForce(b: Bilan, dt: number): number {
  if (b.etat === 'bascule') return -FORCE.perteBascule * dt;
  if (b.effort > FORCE.seuilRepos) return -(b.effort - FORCE.seuilRepos) * FORCE.perte * dt;
  return (FORCE.seuilRepos - b.effort) * FORCE.recuperation * dt;
}
