import Phaser from 'phaser';

// Dimensions du mur, en pixels du jeu (le canevas fait 1400 x 1000).
const MUR = { x: 100, y: 60, largeur: 1200, hauteur: 860 };
const PAS_GRILLE = 50; // trous de vis tous les 50 px, comme sur un vrai pan

export class MurScene extends Phaser.Scene {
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

    // Trous de vis : c'est là que les prises viendront se fixer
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
