import Phaser from 'phaser';
import { PRISES, TYPES, type Prise } from './prises';
import {
  MEMBRES,
  NOMS_MEMBRES,
  MAX_PAR_PRISE,
  attache,
  articulation,
  resoudrePosture,
  type Appuis,
  type Membre,
  type Posture,
} from './grimpeur';

// Dimensions du mur, en pixels du jeu (le canevas fait 1400 x 1000).
const MUR = { x: 100, y: 60, largeur: 1200, hauteur: 860 };
const PAS_GRILLE = 50; // trous de vis tous les 50 px, comme sur un vrai pan
const RAYON_PRISE = 18;
const RAYON_EXTREMITE = 16; // zone cliquable d'une main ou d'un pied

const COULEURS_MEMBRES: Record<Membre, number> = {
  mainG: 0xff7ab8,
  mainD: 0xff7ab8,
  piedG: 0x7ae0ff,
  piedD: 0x7ae0ff,
};

export class MurScene extends Phaser.Scene {
  // Prise occupée par chaque membre
  private placement: Record<Membre, number> = { mainG: 0, mainD: 1, piedG: 2, piedD: 3 };
  private posture!: Posture;
  private selection: Membre | null = null;
  private atteignables = new Set<number>();
  private survol: Prise | null = null;

  private gPrises!: Phaser.GameObjects.Graphics;
  private gGrimpeur!: Phaser.GameObjects.Graphics;
  private texteStatut!: Phaser.GameObjects.Text;
  private texteSurvol!: Phaser.GameObjects.Text;

  constructor() {
    super('mur');
  }

  create(): void {
    this.dessinerMur();
    this.dessinerSol();

    this.add
      .text(700, 30, 'Jeu de bloc : prototype', {
        fontFamily: 'sans-serif',
        fontSize: '24px',
        color: '#f2f2f2',
      })
      .setOrigin(0.5);

    this.gPrises = this.add.graphics();
    this.gGrimpeur = this.add.graphics();

    this.texteStatut = this.add
      .text(700, 950, '', { fontFamily: 'sans-serif', fontSize: '20px', color: '#ffffff' })
      .setOrigin(0.5);
    this.texteSurvol = this.add
      .text(0, 0, '', {
        fontFamily: 'sans-serif',
        fontSize: '16px',
        color: '#ffffff',
        backgroundColor: '#000000cc',
        padding: { x: 8, y: 6 },
        wordWrap: { width: 260 },
      })
      .setDepth(10)
      .setVisible(false);

    const posture = resoudrePosture(this.appuis(this.placement), { x: 725, y: 720 });
    if (!posture) throw new Error('La position de départ est impossible');
    this.posture = posture;

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.clic(p.worldX, p.worldY));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.survoler(p.worldX, p.worldY));
    this.input.keyboard?.on('keydown-ESC', () => this.choisir(null));

    this.redessiner();
  }

  // ---------- Logique ----------

  private appuis(placement: Record<Membre, number>): Appuis {
    const a = {} as Appuis;
    for (const m of MEMBRES) {
      const prise = PRISES[placement[m]];
      a[m] = { x: prise.x, y: prise.y };
    }
    return a;
  }

  /** La posture si le membre allait sur cette prise, ou null si c'est hors de portée. */
  private essayer(membre: Membre, prise: Prise): Posture | null {
    if (this.placement[membre] === prise.id) return null;
    const occupants = MEMBRES.filter((m) => m !== membre && this.placement[m] === prise.id).length;
    if (occupants >= MAX_PAR_PRISE) return null;
    const placement = { ...this.placement, [membre]: prise.id };
    return resoudrePosture(this.appuis(placement), this.posture.bassin);
  }

  private choisir(membre: Membre | null): void {
    this.selection = membre;
    this.atteignables.clear();
    if (membre) {
      for (const prise of PRISES) {
        if (this.essayer(membre, prise)) this.atteignables.add(prise.id);
      }
    }
    this.redessiner();
  }

  private clic(x: number, y: number): void {
    // 1. Clic sur une main ou un pied : on le sélectionne
    const appuis = this.appuis(this.placement);
    let plusProche: Membre | null = null;
    let dMin = RAYON_EXTREMITE;
    for (const m of MEMBRES) {
      // Décalage d'affichage quand deux membres partagent une prise
      const p = this.positionAffichee(m, appuis);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d <= dMin) {
        dMin = d;
        plusProche = m;
      }
    }
    if (plusProche && plusProche !== this.selection) {
      this.choisir(plusProche);
      return;
    }

    // 2. Clic sur une prise avec un membre sélectionné : on le déplace
    const prise = this.priseSous(x, y);
    if (this.selection && prise) {
      const posture = this.essayer(this.selection, prise);
      if (posture) {
        this.placement[this.selection] = prise.id;
        this.posture = posture;
        this.choisir(null);
      } else {
        this.texteStatut.setText(`${NOMS_MEMBRES[this.selection]} : cette prise est hors de portée.`);
      }
      return;
    }

    // 3. Clic ailleurs : on désélectionne
    this.choisir(null);
  }

  private survoler(x: number, y: number): void {
    const prise = this.priseSous(x, y);
    if (prise === this.survol) {
      if (prise) this.placerBulle(x, y);
      return;
    }
    this.survol = prise;
    if (prise) {
      const info = TYPES[prise.type];
      this.texteSurvol.setText(`${info.nom}\n${info.description}`).setVisible(true);
      this.placerBulle(x, y);
    } else {
      this.texteSurvol.setVisible(false);
    }
    this.redessinerPrises();
  }

  private placerBulle(x: number, y: number): void {
    const largeur = this.texteSurvol.width;
    const bx = x + 20 + largeur > 1390 ? x - 20 - largeur : x + 20;
    this.texteSurvol.setPosition(bx, y + 20);
  }

  private priseSous(x: number, y: number): Prise | null {
    for (const prise of PRISES) {
      if (Math.hypot(prise.x - x, prise.y - y) <= RAYON_PRISE + 4) return prise;
    }
    return null;
  }

  /** Si deux membres sont sur la même prise, on les écarte un peu à l'écran. */
  private positionAffichee(m: Membre, appuis: Appuis): { x: number; y: number } {
    const p = appuis[m];
    const partage = MEMBRES.some((autre) => autre !== m && this.placement[autre] === this.placement[m]);
    if (!partage) return p;
    const gauche = m === 'mainG' || m === 'piedG';
    return { x: p.x + (gauche ? -9 : 9), y: p.y };
  }

  // ---------- Dessin ----------

  private redessiner(): void {
    this.redessinerPrises();
    this.redessinerGrimpeur();
    if (this.selection) {
      const n = this.atteignables.size;
      this.texteStatut.setText(
        n > 0
          ? `${NOMS_MEMBRES[this.selection]} : clique une prise entourée de blanc (${n} à portée).`
          : `${NOMS_MEMBRES[this.selection]} : aucune prise à portée d'ici.`,
      );
    } else {
      this.texteStatut.setText('Clique une main (rose) ou un pied (bleu) pour le déplacer.');
    }
  }

  private redessinerPrises(): void {
    const g = this.gPrises;
    g.clear();
    for (const prise of PRISES) {
      const couleur = TYPES[prise.type].couleur;
      if (this.atteignables.has(prise.id)) {
        g.lineStyle(4, 0xffffff, 0.9);
        g.strokeCircle(prise.x, prise.y, RAYON_PRISE + 8);
      }
      g.fillStyle(couleur, 1);
      g.lineStyle(2, 0x000000, 0.5);
      switch (prise.type) {
        case 'bac':
          g.fillCircle(prise.x, prise.y, RAYON_PRISE);
          g.strokeCircle(prise.x, prise.y, RAYON_PRISE);
          g.fillStyle(0x000000, 0.35);
          g.fillEllipse(prise.x, prise.y - 4, 22, 9);
          break;
        case 'reglette':
          g.fillRect(prise.x - 18, prise.y - 5, 36, 10);
          g.strokeRect(prise.x - 18, prise.y - 5, 36, 10);
          break;
        case 'pince':
          g.fillEllipse(prise.x, prise.y, 16, 36);
          g.strokeEllipse(prise.x, prise.y, 16, 36);
          break;
        case 'plat':
          g.fillEllipse(prise.x, prise.y, 40, 24);
          g.strokeEllipse(prise.x, prise.y, 40, 24);
          break;
      }
      if (this.survol === prise) {
        g.lineStyle(2, 0x000000, 0.8);
        g.strokeCircle(prise.x, prise.y, RAYON_PRISE + 3);
      }
    }
  }

  private redessinerGrimpeur(): void {
    const g = this.gGrimpeur;
    g.clear();
    const appuis = this.appuis(this.placement);
    const { bassin, epaules } = this.posture;
    const couleurCorps = 0x2b2b33;

    // Membres
    for (const m of MEMBRES) {
      const depart = attache(m, this.posture);
      const fin = this.positionAffichee(m, appuis);
      const coude = articulation(m, depart, fin);
      g.lineStyle(10, couleurCorps, 1);
      g.lineBetween(depart.x, depart.y, coude.x, coude.y);
      g.lineBetween(coude.x, coude.y, fin.x, fin.y);
    }

    // Torse
    g.lineStyle(18, couleurCorps, 1);
    g.lineBetween(bassin.x, bassin.y, epaules.x, epaules.y);
    g.lineStyle(10, couleurCorps, 1);
    g.lineBetween(epaules.x - 22, epaules.y, epaules.x + 22, epaules.y);
    g.lineBetween(bassin.x - 14, bassin.y, bassin.x + 14, bassin.y);

    // Tête
    const dx = epaules.x - bassin.x;
    const dy = epaules.y - bassin.y;
    const n = Math.hypot(dx, dy);
    g.fillStyle(couleurCorps, 1);
    g.fillCircle(epaules.x + (dx / n) * 26, epaules.y + (dy / n) * 26, 16);

    // Mains et pieds (cliquables)
    for (const m of MEMBRES) {
      const p = this.positionAffichee(m, appuis);
      const choisi = this.selection === m;
      g.fillStyle(COULEURS_MEMBRES[m], 1);
      g.fillCircle(p.x, p.y, choisi ? 11 : 8);
      g.lineStyle(choisi ? 3 : 2, choisi ? 0xffffff : 0x000000, 1);
      g.strokeCircle(p.x, p.y, choisi ? 11 : 8);
    }
  }

  private dessinerMur(): void {
    const g = this.add.graphics();

    // Panneau en contreplaqué
    g.fillStyle(0xc9a26b, 1);
    g.fillRect(MUR.x, MUR.y, MUR.largeur, MUR.hauteur);

    // Joints entre les panneaux (200 px de haut, 300 px de large)
    g.lineStyle(2, 0x9c7a4a, 1);
    for (let y = MUR.y + 200; y < MUR.y + MUR.hauteur; y += 200) {
      g.lineBetween(MUR.x, y, MUR.x + MUR.largeur, y);
    }
    for (let x = MUR.x + 300; x < MUR.x + MUR.largeur; x += 300) {
      g.lineBetween(x, MUR.y, x, MUR.y + MUR.hauteur);
    }

    // Trous de vis : c'est là que les prises sont fixées
    g.fillStyle(0x5a4630, 1);
    for (let x = MUR.x + PAS_GRILLE / 2; x < MUR.x + MUR.largeur; x += PAS_GRILLE) {
      for (let y = MUR.y + PAS_GRILLE / 2; y < MUR.y + MUR.hauteur; y += PAS_GRILLE) {
        g.fillCircle(x, y, 3);
      }
    }

    // Cadre
    g.lineStyle(6, 0x3b2e20, 1);
    g.strokeRect(MUR.x, MUR.y, MUR.largeur, MUR.hauteur);
  }

  private dessinerSol(): void {
    // Tapis de réception sous le mur
    const g = this.add.graphics();
    g.fillStyle(0x2f5d8a, 1);
    g.fillRoundedRect(MUR.x - 40, MUR.y + MUR.hauteur, MUR.largeur + 80, 60, 10);
  }
}
