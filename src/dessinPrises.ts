// Dessin des prises en style « vectoriel plat » : une forme irrégulière,
// une ombre, un reflet et le trou de la vis. Tout est généré par le code.

import type Phaser from 'phaser';
import type { Prise } from './prises';

type Graphics = Phaser.GameObjects.Graphics;
interface Pt {
  x: number;
  y: number;
}

/** Bruit déterministe entre -1 et 1, pour que chaque prise garde sa forme. */
function bruit(graine: number, i: number): number {
  const s = Math.sin(graine * 127.1 + i * 311.7) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}

/** Contour d'une forme molle autour de (cx, cy). */
function forme(cx: number, cy: number, rx: number, ry: number, graine: number, irregularite: number, rotation = 0): Pt[] {
  const n = 28;
  const bosses = [0, 1, 2, 3, 4].map((k) => bruit(graine, k));
  const pts: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    // Quelques bosses douces plutôt qu'un bruit pointe par pointe
    let r = 1;
    for (let k = 0; k < 5; k++) r += irregularite * 0.25 * bosses[k] * Math.cos((k + 2) * a + k * 1.7);
    const x = Math.cos(a) * rx * r;
    const y = Math.sin(a) * ry * r;
    pts.push({
      x: cx + x * Math.cos(rotation) - y * Math.sin(rotation),
      y: cy + x * Math.sin(rotation) + y * Math.cos(rotation),
    });
  }
  return pts;
}

function nuance(couleur: number, facteur: number): number {
  const r = Math.min(255, Math.round(((couleur >> 16) & 0xff) * facteur));
  const v = Math.min(255, Math.round(((couleur >> 8) & 0xff) * facteur));
  const b = Math.min(255, Math.round((couleur & 0xff) * facteur));
  return (r << 16) | (v << 8) | b;
}

function remplir(g: Graphics, pts: Pt[], couleur: number, alpha = 1): void {
  g.fillStyle(couleur, alpha);
  g.fillPoints(pts as unknown as Phaser.Math.Vector2[], true);
}

function vis(g: Graphics, x: number, y: number): void {
  // Vis noire dans sa rondelle claire, comme sur les prises de salle
  g.fillStyle(0xe8e8e8, 1);
  g.fillCircle(x, y, 4.5);
  g.fillStyle(0x1a1a1a, 1);
  g.fillCircle(x, y, 2.8);
}

export const COULEURS_PRISES = {
  bac: 0xe2702a, // orange
  reglette: 0xd9433a, // rouge (le bois se confondait avec le mur)
  pince: 0x7b4fa0, // violet
  plat: 0x2f8fb5, // bleu canard
};

export function dessinerPrise(g: Graphics, prise: Prise): void {
  const { x, y, id } = prise;
  // Plus la prise est grosse, mieux elle se tient : on la dessine à sa taille
  const k = prise.taille;
  const forme_ = (cx: number, cy: number, rx: number, ry: number, graine: number, irr: number, rot = 0) =>
    forme(x + (cx - x) * k, y + (cy - y) * k, rx * k, ry * k, graine, irr, rot);
  const base = COULEURS_PRISES[prise.type];
  const sombre = nuance(base, 0.72);
  const clair = nuance(base, 1.25);

  switch (prise.type) {
    case 'bac': {
      // Grosse prise ronde avec une poche profonde en haut
      const contour = forme_(x, y, 21, 18, id, 0.35, bruit(id, 9) * 0.4);
      remplir(g, forme_(x + 2, y + 3, 21, 18, id, 0.35, bruit(id, 9) * 0.4), 0x000000, 0.25);
      remplir(g, contour, base);
      remplir(g, forme_(x, y + 4, 16, 12, id + 1, 0.2), sombre);
      remplir(g, forme_(x, y - 6, 12, 6, id + 2, 0.15), nuance(base, 0.35)); // la poche
      vis(g, x, y + 7);
      break;
    }
    case 'reglette': {
      // Petit rebord en bois : une lame avec une tranche plus claire sur le dessus
      const rot = bruit(id, 9) * 0.12;
      remplir(g, forme_(x + 2, y + 3, 22, 6, id, 0.1, rot), 0x000000, 0.25);
      remplir(g, forme_(x, y, 22, 6, id, 0.1, rot), sombre);
      remplir(g, forme_(x, y - 2, 20, 3, id + 1, 0.05, rot), clair);
      vis(g, x, y + 1);
      break;
    }
    case 'pince': {
      // Prise haute et étroite, à serrer
      const rot = bruit(id, 9) * 0.35;
      remplir(g, forme_(x + 2, y + 3, 10, 21, id, 0.3, rot), 0x000000, 0.25);
      remplir(g, forme_(x, y, 10, 21, id, 0.3, rot), base);
      remplir(g, forme_(x + 3, y + 2, 5, 16, id + 1, 0.2, rot), sombre);
      remplir(g, forme_(x - 3, y - 6, 3, 8, id + 2, 0.2, rot), clair);
      vis(g, x, y);
      break;
    }
    case 'plat': {
      // Dôme large et lisse, sans rebord : un grand reflet, pas de poche
      const rot = bruit(id, 9) * 0.25;
      remplir(g, forme_(x + 2, y + 3, 24, 15, id, 0.25, rot), 0x000000, 0.25);
      remplir(g, forme_(x, y, 24, 15, id, 0.25, rot), sombre);
      remplir(g, forme_(x - 2, y - 2, 20, 11, id + 1, 0.2, rot), base);
      remplir(g, forme_(x - 7, y - 6, 8, 4, id + 2, 0.2, rot), clair);
      vis(g, x + 4, y + 2);
      break;
    }
  }
}
