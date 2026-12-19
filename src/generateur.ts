// Générateur de blocs : tire des prises au hasard, puis vérifie par une recherche
// que le bloc est faisable (TOP atteint à deux mains sans tomber à court de force).

import { creerPrise, type Prise, type TypePrise } from './prises';
import { MEMBRES, MAX_PAR_PRISE, postureApresMouvement, resoudrePosture, type Appuis, type Membre, type Posture } from './grimpeur';
import { bilan, coutMouvement, variationForce } from './equilibre';

// Seule la force à zéro fait tomber : un mauvais équilibre coûte de la force (voir equilibre.ts).

export interface Bloc {
  graine: number;
  prises: Prise[];
  postureDepart: Posture;
  /** Nombre de mouvements de la solution trouvée (pas forcément la plus courte). */
  solution: number;
}

/** Un mouvement : tel membre va sur telle prise. */
export interface Coup {
  membre: Membre;
  prise: number;
}

export const REGLAGES_GENERATEUR = {
  prisesIntermediaires: 11,
  ecartMin: 75, // px entre deux prises
  pauseParMouvement: 8, // s de réflexion supposées entre deux mouvements (joueur qui prend son temps)
  forceFinaleMin: 15, // le bloc doit passer avec au moins cette force au TOP
  mouvementsMin: 4, // pas de bloc trop court
  mouvementsMax: 12, // ni trop long
  expansionsMax: 2500, // limite de la recherche, pour rester rapide
  essaisMax: 30,
};

/** Générateur pseudo-aléatoire à graine (mulberry32) : même graine, même bloc. */
function hasard(graine: number): () => number {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const colonne = (i: number) => 125 + 50 * i; // trous de vis
const ligne = (j: number) => 85 + 50 * j;

function tirerType(r: () => number, poids: Record<TypePrise, number>): TypePrise {
  const total = Object.values(poids).reduce((a, b) => a + b, 0);
  let x = r() * total;
  for (const [t, p] of Object.entries(poids) as [TypePrise, number][]) {
    if ((x -= p) < 0) return t;
  }
  return 'bac';
}

/** Tire les prises d'un bloc (sans vérifier qu'il est faisable). */
function tirerPrises(r: () => number): Prise[] {
  const entier = (min: number, max: number) => min + Math.floor(r() * (max - min + 1));
  const c = entier(6, 17); // colonne du centre du départ : x de 425 à 975
  const prises: Prise[] = [];
  // Chaque prise a sa taille (0,75 à 1,25) et son relief pour les pieds (0,8 à 1,2)
  const ajouter = (type: TypePrise, x: number, y: number, taille = 0.75 + r() * 0.5) =>
    prises.push(creerPrise(prises.length, type, x, y, taille, 0.8 + r() * 0.4));

  // Départ des mains (y = 585) et des pieds (y = 835)
  ajouter(r() < 0.7 ? 'bac' : 'pince', colonne(c - 1), ligne(10));
  ajouter(r() < 0.7 ? 'bac' : 'pince', colonne(c + 1), ligne(10));
  ajouter(tirerType(r, { bac: 1, reglette: 3, pince: 0, plat: 1 }), colonne(c - entier(1, 2)), ligne(15));
  ajouter(tirerType(r, { bac: 1, reglette: 3, pince: 0, plat: 1 }), colonne(c + entier(1, 2)), ligne(15));

  // Prises intermédiaires, entre le départ et le haut du mur
  const loin = (x: number, y: number) => prises.every((p) => Math.hypot(p.x - x, p.y - y) >= REGLAGES_GENERATEUR.ecartMin);
  const top = { x: colonne(Math.min(Math.max(c + entier(-4, 4), 1), 22)), y: ligne(entier(2, 4)) };
  let tentatives = 0;
  while (prises.length < 4 + REGLAGES_GENERATEUR.prisesIntermediaires && tentatives++ < 500) {
    const x = colonne(Math.min(Math.max(c + entier(-6, 6), 0), 23));
    const y = ligne(entier(5, 13));
    if (loin(x, y) && Math.hypot(top.x - x, top.y - y) >= REGLAGES_GENERATEUR.ecartMin) {
      ajouter(tirerType(r, { bac: 2, reglette: 3, pince: 2, plat: 2 }), x, y);
    }
  }
  ajouter('bac', top.x, top.y, 1.1); // le TOP, toujours en dernier, et bien gros
  return prises;
}

const cle = (pl: Record<Membre, number>) => MEMBRES.map((m) => pl[m]).join(',');

function appuisDe(prises: Prise[], pl: Record<Membre, number>): Appuis {
  const a = {} as Appuis;
  for (const m of MEMBRES) a[m] = { x: prises[pl[m]].x, y: prises[pl[m]].y };
  return a;
}

function typesDe(prises: Prise[], pl: Record<Membre, number>): Record<Membre, Prise> {
  const t = {} as Record<Membre, Prise>;
  for (const m of MEMBRES) t[m] = prises[pl[m]];
  return t;
}

interface Noeud {
  pl: Record<Membre, number>;
  posture: Posture;
  force: number;
  mouvements: number;
  coups: Coup[];
  priorite: number;
}

// On explore d'abord les positions qui gardent de la force, en peu de mouvements,
// avec les mains proches du TOP (recherche guidée, bien plus rapide)
const priorite = (force: number, mouvements: number, distanceTop: number) =>
  force - 12 * mouvements - 0.25 * distanceTop;

/**
 * Cherche une façon de grimper le bloc, en essayant d'abord les positions où il reste
 * le plus de force. Renvoie le nombre de mouvements, ou null si le bloc ne passe pas.
 */
export function resoudre(
  prises: Prise[],
  postureDepart: Posture,
  depart: Record<Membre, number> = { mainG: 0, mainD: 1, piedG: 2, piedD: 3 },
  forceDepart = 100,
): Coup[] | null {
  const R = REGLAGES_GENERATEUR;
  const top = prises.length - 1;
  const tas: Noeud[] = [
    { pl: depart, posture: postureDepart, force: forceDepart, mouvements: 0, coups: [], priorite: 0 },
  ];
  const vus = new Set<string>();
  let expansions = 0;

  while (tas.length > 0 && expansions < R.expansionsMax) {
    // On prend la position avec le plus de force (tas binaire)
    const n = retirerMax(tas);
    const k = cle(n.pl);
    if (vus.has(k)) continue;
    vus.add(k);
    expansions++;
    if (n.pl.mainG === top && n.pl.mainD === top) return n.coups;

    const appuis = appuisDe(prises, n.pl);
    const types = typesDe(prises, n.pl);
    for (const m of MEMBRES) {
      const sur3 = bilan(n.posture, appuis, types, MEMBRES.filter((x) => x !== m));
      const cout = coutMouvement(sur3);
      for (const p of prises) {
        if (n.pl[m] === p.id) continue;
        // Pas de pied sur le TOP, et au plus 2 membres par prise
        if ((m === 'piedG' || m === 'piedD') && p.id === top) continue;
        if (MEMBRES.filter((o) => o !== m && n.pl[o] === p.id).length >= MAX_PAR_PRISE) continue;
        const pl = { ...n.pl, [m]: p.id };
        if (vus.has(cle(pl))) continue;
        const apres = appuisDe(prises, pl);
        const posture = postureApresMouvement(m, appuis, apres, n.posture.bassin);
        if (!posture) continue;
        const b = bilan(posture, apres, typesDe(prises, pl));
        const force = Math.min(100, n.force - cout + variationForce(b, R.pauseParMouvement));
        if (force < R.forceFinaleMin) continue;
        const mouvements = n.mouvements + 1;
        ajouterTas(tas, {
          pl,
          posture,
          force,
          mouvements,
          coups: [...n.coups, { membre: m, prise: p.id }],
          priorite: priorite(force, mouvements, distanceMains(prises, pl, top)),
        });
      }
    }
  }
  return null;
}

function distanceMains(prises: Prise[], pl: Record<Membre, number>, top: number): number {
  const t = prises[top];
  return (['mainG', 'mainD'] as Membre[]).reduce((s, m) => s + Math.hypot(prises[pl[m]].x - t.x, prises[pl[m]].y - t.y), 0);
}

/** Tire un bloc à partir d'une graine ; null s'il n'est pas faisable ou trop facile. */
export function genererBloc(graine: number): Bloc | null {
  const r = hasard(graine);
  const prises = tirerPrises(r);
  const depart = { mainG: 0, mainD: 1, piedG: 2, piedD: 3 };
  const centre = (prises[0].x + prises[1].x) / 2;
  const postureDepart = resoudrePosture(appuisDe(prises, depart), { x: centre, y: 720 });
  if (!postureDepart) return null;
  if (bilan(postureDepart, appuisDe(prises, depart), typesDe(prises, depart)).etat !== 'stable') return null;
  const coups = resoudre(prises, postureDepart);
  if (coups === null) return null;
  if (coups.length < REGLAGES_GENERATEUR.mouvementsMin || coups.length > REGLAGES_GENERATEUR.mouvementsMax) return null;
  return { graine, prises, postureDepart, solution: coups.length };
}

/** Essaie des graines à la suite jusqu'à trouver un bloc faisable. */
export function nouveauBloc(graine = Math.floor(Math.random() * 1e6)): Bloc | null {
  for (let i = 0; i < REGLAGES_GENERATEUR.essaisMax; i++) {
    const bloc = genererBloc(graine + i);
    if (bloc) return bloc;
  }
  return null;
}

// --- Tas binaire (max sur la priorité) ---
function ajouterTas(tas: Noeud[], n: Noeud): void {
  tas.push(n);
  let i = tas.length - 1;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (tas[p].priorite >= tas[i].priorite) break;
    [tas[p], tas[i]] = [tas[i], tas[p]];
    i = p;
  }
}

function retirerMax(tas: Noeud[]): Noeud {
  const max = tas[0];
  const fin = tas.pop()!;
  if (tas.length > 0) {
    tas[0] = fin;
    let i = 0;
    for (;;) {
      const g = 2 * i + 1;
      const d = g + 1;
      let m = i;
      if (g < tas.length && tas[g].priorite > tas[m].priorite) m = g;
      if (d < tas.length && tas[d].priorite > tas[m].priorite) m = d;
      if (m === i) break;
      [tas[m], tas[i]] = [tas[i], tas[m]];
      i = m;
    }
  }
  return max;
}
