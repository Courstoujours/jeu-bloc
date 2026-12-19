// Dessin du grimpeur, vu de dos (il fait face au mur) :
// cheveux, t-shirt, pantalon, bras et jambes galbés, chaussons d'escalade.

import type Phaser from 'phaser';
import { attache, articulation, type Membre, type Point, type Posture } from './grimpeur';

type Graphics = Phaser.GameObjects.Graphics;

const PEAU = 0xe0ac69;
const PEAU_OMBRE = 0xc68f50;
const CHEVEUX = 0x4a2f1b;
const TSHIRT = 0x2a9d8f;
const TSHIRT_OMBRE = 0x21867a;
const PANTALON = 0x3d405b;
const PANTALON_OMBRE = 0x30334a;
const CHAUSSON = 0xd62828;
const SEMELLE = 0x2b2b2b;
const SAC_MAGNESIE = 0xf0e6d2;

export interface OptionsDessin {
  /** Position affichée de chaque main et pied (décalée si deux membres partagent une prise). */
  extremites: Record<Membre, Point>;
  /** Transparence (pour la chute). */
  alpha: number;
  /** Contour clair autour du corps quand le joueur l'attrape. */
  attrape: boolean;
}

/** Segment galbé : un trapèze arrondi, épais au départ et plus fin à l'arrivée. */
function segment(g: Graphics, a: Point, b: Point, largeurA: number, largeurB: number, couleur: number, alpha: number) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const n = Math.hypot(dx, dy) || 1;
  const px = -dy / n;
  const py = dx / n;
  g.fillStyle(couleur, alpha);
  g.fillPoints(
    [
      { x: a.x + px * largeurA, y: a.y + py * largeurA },
      { x: b.x + px * largeurB, y: b.y + py * largeurB },
      { x: b.x - px * largeurB, y: b.y - py * largeurB },
      { x: a.x - px * largeurA, y: a.y - py * largeurA },
    ] as unknown as Phaser.Math.Vector2[],
    true,
  );
  g.fillCircle(a.x, a.y, largeurA);
  g.fillCircle(b.x, b.y, largeurB);
}

function entre(a: Point, b: Point, t: number): Point {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}



export function dessinerGrimpeur(g: Graphics, posture: Posture, o: OptionsDessin): void {
  const { bassin, epaules } = posture;
  const a = o.alpha;

  // Axe du corps (du bassin vers les épaules) et sa perpendiculaire
  const dx = epaules.x - bassin.x;
  const dy = epaules.y - bassin.y;
  const n = Math.hypot(dx, dy) || 1;
  const ux = dx / n;
  const uy = dy / n;
  const px = -uy;
  const py = ux;
  const lat = (p: Point, d: number, le = 0): Point => ({ x: p.x + px * d + ux * le, y: p.y + py * d + uy * le });

  // --- Jambes (derrière le torse) ---
  for (const m of ['piedG', 'piedD'] as Membre[]) {
    const hanche = attache(m, posture);
    const pied = o.extremites[m];
    const genou = articulation(m, hanche, pied);
    segment(g, hanche, genou, 10, 7.5, PANTALON, a); // cuisse
    segment(g, genou, pied, 7.5, 5, PANTALON_OMBRE, a); // mollet
    // Chausson : pointe vers le mur, on voit le talon et un peu de la semelle
    g.fillStyle(CHAUSSON, a);
    g.fillEllipse(pied.x, pied.y + 2, 20, 10);
    g.fillStyle(SEMELLE, a);
    g.fillEllipse(pied.x, pied.y + 5, 16, 4);
  }

  // --- Torse : t-shirt plus large aux épaules qu'à la taille ---
  const epG = lat(epaules, -27, 4);
  const epD = lat(epaules, 27, 4);
  const tailleG = lat(bassin, -16, 22);
  const tailleD = lat(bassin, 16, 22);
  const hancheG = lat(bassin, -18, 0);
  const hancheD = lat(bassin, 18, 0);
  g.fillStyle(PANTALON, a);
  g.fillPoints([tailleG, tailleD, hancheD, lat(bassin, 16, -10), lat(bassin, -16, -10), hancheG] as unknown as Phaser.Math.Vector2[], true);
  g.fillStyle(TSHIRT, a);
  g.fillPoints([epG, lat(epaules, -20, 10), lat(epaules, 20, 10), epD, tailleD, tailleG] as unknown as Phaser.Math.Vector2[], true);
  // Ombre du dos et pli du t-shirt
  g.fillStyle(TSHIRT_OMBRE, a);
  g.fillPoints([lat(epaules, -3, 6), lat(epaules, 3, 6), lat(bassin, 2, 24), lat(bassin, -2, 24)] as unknown as Phaser.Math.Vector2[], true);
  // Ceinture et sac à magnésie
  g.lineStyle(3, PANTALON_OMBRE, a);
  g.lineBetween(tailleG.x, tailleG.y, tailleD.x, tailleD.y);
  const sac = lat(bassin, 6, 14);
  g.fillStyle(SAC_MAGNESIE, a);
  g.fillRoundedRect(sac.x - 7, sac.y - 6, 14, 13, 4);
  g.fillStyle(0xffffff, a);
  g.fillRect(sac.x - 7, sac.y - 6, 14, 3);

  // --- Bras (devant le torse, vu de dos ils partent des épaules) ---
  for (const m of ['mainG', 'mainD'] as Membre[]) {
    const epaule = attache(m, posture);
    const main = o.extremites[m];
    const coude = articulation(m, epaule, main);
    segment(g, epaule, coude, 8, 6.5, PEAU, a); // bras
    segment(g, epaule, entre(epaule, coude, 0.45), 9.5, 8.5, TSHIRT, a); // manche
    segment(g, coude, main, 6.5, 5, PEAU_OMBRE, a); // avant-bras
    // Main posée sur la prise : paume vers le mur, on voit le dos de la main
    g.fillStyle(PEAU, a);
    g.fillEllipse(main.x, main.y - 2, 11, 13);
  }

  // --- Cou et tête : on voit les cheveux et le bout des oreilles ---
  const cou = lat(epaules, 0, 10);
  const tete = lat(epaules, 0, 29);
  segment(g, lat(epaules, 0, 2), cou, 5.5, 5, PEAU_OMBRE, a);
  g.fillStyle(PEAU, a);
  g.fillCircle(lat(tete, -14.5, 0).x, lat(tete, -14.5, 0).y, 3.5);
  g.fillCircle(lat(tete, 14.5, 0).x, lat(tete, 14.5, 0).y, 3.5);
  g.fillCircle(tete.x, tete.y, 15);
  g.fillStyle(CHEVEUX, a);
  g.fillCircle(tete.x + ux * 1.5, tete.y + uy * 1.5, 15);
  g.fillStyle(0x5e3c24, a); // reflet dans les cheveux
  g.fillEllipse(lat(tete, -4, 5).x, lat(tete, -4, 5).y, 8, 5);

  if (o.attrape) {
    g.lineStyle(2, 0xffffff, 0.8);
    g.strokePoints([epG, epD, hancheD, hancheG] as unknown as Phaser.Math.Vector2[], true);
  }
}


