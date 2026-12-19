// Le grimpeur : 4 membres posés sur des prises, et un corps (bassin + épaules)
// placé pour que chaque membre atteigne sa prise. Pas de Phaser ici : que du calcul.

export type Membre = 'mainG' | 'mainD' | 'piedG' | 'piedD';
export const MEMBRES: Membre[] = ['mainG', 'mainD', 'piedG', 'piedD'];

export const NOMS_MEMBRES: Record<Membre, string> = {
  mainG: 'Main gauche',
  mainD: 'Main droite',
  piedG: 'Pied gauche',
  piedD: 'Pied droit',
};

export interface Point {
  x: number;
  y: number;
}

// Mesures en pixels (environ 165 px pour 1 m).
export const MESURES = {
  bras: 125, // de l'épaule à la main, bras tendu
  jambe: 160, // de la hanche au pied, jambe tendue
  torse: 80, // du bassin aux épaules
  epaules: 22, // demi-largeur des épaules
  hanches: 14, // demi-largeur du bassin
};

/** Un membre ne peut pas se replier plus que cette fraction de sa longueur. */
export const REPLI_MIN = 0.35;

/** Un pied ne peut pas monter plus haut que la hanche plus cette marge (en px). */
export const PIED_AU_DESSUS_HANCHE = 10;

export const MAX_PAR_PRISE = 2; // deux membres peuvent partager une prise

export type Appuis = Record<Membre, Point>;

export interface Posture {
  bassin: Point;
  epaules: Point;
}

const estMain = (m: Membre) => m === 'mainG' || m === 'mainD';
const cote = (m: Membre) => (m === 'mainG' || m === 'piedG' ? -1 : 1);

function moyenne(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/** Épaules : au-dessus du bassin, penchées vers les mains. */
function calculerEpaules(bassin: Point, appuis: Appuis): Point {
  const mains = moyenne(appuis.mainG, appuis.mainD);
  let dx = (mains.x - bassin.x) * 0.5;
  let dy = -1 * MESURES.torse; // plutôt vertical
  const n = Math.hypot(dx, dy);
  dx = (dx / n) * MESURES.torse;
  dy = (dy / n) * MESURES.torse;
  return { x: bassin.x + dx, y: bassin.y + dy };
}

/** Point du corps où le membre est attaché (épaule ou hanche). */
export function attache(m: Membre, posture: Posture): Point {
  if (estMain(m)) return { x: posture.epaules.x + cote(m) * MESURES.epaules, y: posture.epaules.y };
  return { x: posture.bassin.x + cote(m) * MESURES.hanches, y: posture.bassin.y };
}

export function longueur(m: Membre): number {
  return estMain(m) ? MESURES.bras : MESURES.jambe;
}

/**
 * Place le corps pour que chaque membre atteigne sa prise.
 * On part de la position précédente, on laisse le corps « tomber » un peu
 * (gravité), puis on le rapproche des prises trop loin jusqu'à ce que tout tienne.
 * Avec affaissement = 0 et un point de départ choisi par le joueur, on obtient
 * la position la plus proche de ce point où toutes les prises restent tenues.
 * Renvoie null si aucune position ne permet d'atteindre toutes les prises.
 */
export function resoudrePosture(appuis: Appuis, depart: Point, affaissement = 15): Posture | null {
  const bassin = { x: depart.x, y: depart.y + affaissement };
  for (let i = 0; i < 200; i++) {
    let corrX = 0;
    let corrY = 0;
    const posture = { bassin, epaules: calculerEpaules(bassin, appuis) };
    for (const m of MEMBRES) {
      const a = attache(m, posture);
      const p = appuis[m];
      const d = Math.hypot(p.x - a.x, p.y - a.y);
      // Trop loin : on rapproche le corps. Trop près (membre écrasé) : on l'écarte.
      const exces = d > longueur(m) ? d - longueur(m) : d < longueur(m) * REPLI_MIN ? d - longueur(m) * REPLI_MIN : 0;
      if (exces !== 0 && d > 0.001) {
        corrX += ((p.x - a.x) / d) * exces;
        corrY += ((p.y - a.y) / d) * exces;
      }
    }
    // Un pied plus haut que la hanche : il faut monter le bassin
    for (const m of ['piedG', 'piedD'] as const) {
      const depasse = bassin.y - (appuis[m].y + PIED_AU_DESSUS_HANCHE);
      if (depasse > 0) corrY = Math.min(corrY, -depasse);
    }
    if (Math.abs(corrX) < 0.01 && Math.abs(corrY) < 0.01) break;
    bassin.x += corrX * 0.5;
    bassin.y += corrY * 0.5;
  }
  const posture = { bassin, epaules: calculerEpaules(bassin, appuis) };
  for (const m of MEMBRES) {
    const a = attache(m, posture);
    const d = Math.hypot(appuis[m].x - a.x, appuis[m].y - a.y);
    if (d > longueur(m) + 1 || d < longueur(m) * REPLI_MIN - 1) return null;
    if (!estMain(m) && bassin.y > appuis[m].y + PIED_AU_DESSUS_HANCHE + 1) return null;
  }
  return posture;
}

/**
 * Position du coude ou du genou, pour un membre en deux segments égaux.
 * Les coudes et les genoux plient vers l'extérieur du corps.
 */
export function articulation(m: Membre, depart: Point, fin: Point): Point {
  const seg = longueur(m) / 2;
  const dx = fin.x - depart.x;
  const dy = fin.y - depart.y;
  const d = Math.min(Math.hypot(dx, dy), seg * 2);
  const milieu = moyenne(depart, fin);
  const h = Math.sqrt(Math.max(seg * seg - (d / 2) * (d / 2), 0));
  const n = Math.hypot(dx, dy) || 1;
  // Perpendiculaire au segment, orientée vers l'extérieur du corps,
  // et vers le bas pour un coude, vers le haut pour un genou
  let px = -dy / n;
  let py = dx / n;
  const vertical = estMain(m) ? 0.5 : -0.5;
  if (cote(m) * px + vertical * py < 0) {
    px = -px;
    py = -py;
  }
  return { x: milieu.x + px * h, y: milieu.y + py * h };
}

/**
 * Posture après avoir posé un membre sur une nouvelle prise.
 * Si un pied monte, le grimpeur pousse dessus et se relève : on vise un bassin
 * au-dessus de ce pied, puis on prend la position tenable la plus proche.
 * Sinon il reste pendu, bras tendus (on laisse le corps descendre un peu).
 */
export function postureApresMouvement(
  membre: Membre,
  avant: Appuis,
  apres: Appuis,
  bassin: Point,
): Posture | null {
  const pieds = !estMain(membre);
  if (pieds && apres[membre].y < avant[membre].y - 20) {
    const pied = apres[membre];
    const cible = { x: bassin.x + (pied.x - bassin.x) * 0.6, y: pied.y - MESURES.jambe * 0.55 };
    const relevee = resoudrePosture(apres, cible, 0);
    if (relevee) return relevee;
  }
  return resoudrePosture(apres, bassin);
}
