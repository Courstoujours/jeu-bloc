import Phaser from 'phaser';
import { PRISES, TYPES, DEPART_MAINS, TOP, BLOC_CLASSIQUE, installerBloc, type Prise } from './prises';
import { nouveauBloc, resoudre, type Coup } from './generateur';
import {
  MEMBRES,
  NOMS_MEMBRES,
  MAX_PAR_PRISE,
  attache,
  articulation,
  resoudrePosture,
  postureApresMouvement,
  type Appuis,
  type Point,
  type Membre,
  type Posture,
} from './grimpeur';
import { bilan, coutMouvement, variationForce, type Bilan, type Etat } from './equilibre';
import { dessinerPrise } from './dessinPrises';
import { dessinerGrimpeur } from './dessinGrimpeur';

// Dimensions du mur, en pixels du jeu (le canevas fait 1400 x 1000).
const MUR = { x: 100, y: 60, largeur: 1200, hauteur: 860 };
const PAS_GRILLE = 50; // trous de vis tous les 50 px, comme sur un vrai pan
const RAYON_PRISE = 18;
const RAYON_EXTREMITE = 16; // zone cliquable d'une main ou d'un pied
const RAYON_TORSE = 22; // zone cliquable du torse, pour déplacer le bassin

const DEPART: Record<Membre, number> = { mainG: 0, mainD: 1, piedG: 2, piedD: 3 };


const CLE_RECORD = 'jeu-bloc:record:'; // + numéro du bloc
const DUREE_MOUVEMENT = 450; // ms : le corps se décale d'abord, puis le membre part vers la prise
const GRAVITE = 2500; // px/s², pour l'animation de chute

interface Animation {
  membre: Membre;
  de: Point;
  vers: Point;
  postureDe: Posture;
  postureVers: Posture;
  debut: number;
}

interface Record_ {
  mouvements: number;
  temps: number; // en secondes
}

const COULEURS_ETAT: Record<Etat, number> = { stable: 0x4cd964, limite: 0xffa630, bascule: 0xff4d4d };
const TEXTES_ETAT: Record<Etat, string> = {
  stable: 'Équilibre : stable',
  limite: 'Équilibre : décalé, les bras forcent',
  bascule: 'Équilibre : tu pivotes, tes bras s\'épuisent !',
};

export class MurScene extends Phaser.Scene {
  private placement: Record<Membre, number> = { ...DEPART };

  private posture!: Posture;
  private postureDepart!: Posture;
  private graine = 0; // numéro du bloc en cours (0 = bloc classique)
  private solution = 0;
  private etiquettes: Phaser.GameObjects.Text[] = [];
  private texteBloc!: Phaser.GameObjects.Text;
  private indice: (Coup & { jusqua: number }) | null = null;
  private selection: Membre | null = null;
  private atteignables = new Set<number>();
  private survol: Prise | null = null;
  private glisse = false; // le joueur déplace le bassin
  private force = 100;
  private tombe = false;
  private reussi = false;
  private mouvements = 0;
  private chrono = 0; // secondes depuis le début de l'essai
  private record: Record_ | null = null;
  private bilanActuel!: Bilan;
  private messageTemporaire: { texte: string; jusqua: number } | null = null;
  private anim: Animation | null = null;
  private debutChute = 0;

  private gPrises!: Phaser.GameObjects.Graphics;
  private gGrimpeur!: Phaser.GameObjects.Graphics;
  private gInterface!: Phaser.GameObjects.Graphics;
  private texteStatut!: Phaser.GameObjects.Text;
  private texteSurvol!: Phaser.GameObjects.Text;
  private texteEquilibre!: Phaser.GameObjects.Text;
  private texteChute!: Phaser.GameObjects.Text;
  private texteScore!: Phaser.GameObjects.Text;
  private texteRecord!: Phaser.GameObjects.Text;

  constructor() {
    super('mur');
  }

  create(): void {
    this.dessinerMur();
    this.dessinerSol();

    this.texteScore = this.add
      .text(720, 22, '', { fontFamily: 'sans-serif', fontSize: '18px', color: '#f2f2f2' })
      .setOrigin(0.5);
    this.texteRecord = this.add
      .text(720, 46, '', { fontFamily: 'sans-serif', fontSize: '14px', color: '#b8b8c0' })
      .setOrigin(0.5);
    this.add
      .text(420, 30, '↺ Recommencer (R)', { fontFamily: 'sans-serif', fontSize: '16px', color: '#9fd3ff' })
      .setOrigin(0, 0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => {
        e.stopPropagation();
        this.recommencer();
      });
    this.add
      .text(110, 50, '✦ Nouveau bloc (N)', { fontFamily: 'sans-serif', fontSize: '14px', color: '#9fd3ff' })
      .setOrigin(0, 0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => {
        e.stopPropagation();
        this.changerDeBloc();
      });
    this.add
      .text(420, 50, '💡 Indice (H)', { fontFamily: 'sans-serif', fontSize: '14px', color: '#ffd166' })
      .setOrigin(0, 0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => {
        e.stopPropagation();
        this.donnerIndice();
      });
    this.texteBloc = this.add
      .text(1290, 50, '', { fontFamily: 'sans-serif', fontSize: '14px', color: '#b8b8c0' })
      .setOrigin(1, 0.5);
    this.add.text(110, 20, 'Force', { fontFamily: 'sans-serif', fontSize: '16px', color: '#f2f2f2' });

    this.gPrises = this.add.graphics();
    const style = { fontFamily: 'sans-serif', fontSize: '14px', color: '#ffffff', fontStyle: 'bold' };
    this.etiquettes = ['D', 'D', 'TOP'].map((t) => this.add.text(0, 0, t, style).setOrigin(0.5));
    this.gGrimpeur = this.add.graphics();
    this.gInterface = this.add.graphics();

    this.texteEquilibre = this.add
      .text(1290, 30, '', { fontFamily: 'sans-serif', fontSize: '18px', color: '#ffffff' })
      .setOrigin(1, 0.5);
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
        wordWrap: { width: 280 },
      })
      .setDepth(10)
      .setVisible(false);
    this.texteChute = this.add
      .text(700, 480, 'Chute !\nClique pour recommencer', {
        fontFamily: 'sans-serif',
        fontSize: '48px',
        color: '#ffffff',
        align: 'center',
        backgroundColor: '#000000aa',
        padding: { x: 30, y: 20 },
      })
      .setOrigin(0.5)
      .setDepth(20)
      .setVisible(false);

    // Un bloc précis peut être demandé dans l'adresse : ?bloc=1234 (0 = le bloc classique)
    const demande = new URLSearchParams(window.location.search).get('bloc');
    this.changerDeBloc(demande !== null && /^\d+$/.test(demande) ? Number(demande) : undefined);

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.clic(p.worldX, p.worldY));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.survoler(p.worldX, p.worldY));
    this.input.on('pointerup', () => this.lacher());
    this.input.keyboard?.on('keydown-ESC', () => this.choisir(null));
    this.input.keyboard?.on('keydown-R', () => this.recommencer());
    this.input.keyboard?.on('keydown-N', () => this.changerDeBloc());
    this.input.keyboard?.on('keydown-H', () => this.donnerIndice());
  }

  /** Tire un nouveau bloc faisable (ou charge le bloc demandé) et remet le grimpeur au départ. */
  private changerDeBloc(graine?: number): void {
    const bloc = graine === 0 ? null : nouveauBloc(graine);
    if (bloc) {
      installerBloc(bloc.prises);
      this.graine = bloc.graine;
      this.solution = bloc.solution;
      this.postureDepart = bloc.postureDepart;
    } else {
      // Bloc classique (demandé, ou si le générateur n'a rien trouvé)
      installerBloc(BLOC_CLASSIQUE);
      this.graine = 0;
      this.solution = 9;
      this.postureDepart = resoudrePosture(this.appuis({ mainG: 0, mainD: 1, piedG: 2, piedD: 3 }), { x: 725, y: 720 })!;
    }
    const [d1, d2] = DEPART_MAINS.map((id) => PRISES[id]);
    this.etiquettes[0].setPosition(d1.x, d1.y - 34);
    this.etiquettes[1].setPosition(d2.x, d2.y - 34);
    this.etiquettes[2].setPosition(PRISES[TOP].x, PRISES[TOP].y - 36);
    this.texteBloc.setText(`Bloc n° ${this.graine} · une solution en ${this.solution} mouvements`);
    this.record = lireRecord(this.graine);
    // L'adresse garde le numéro du bloc, pour le rejouer ou le partager
    const url = new URL(window.location.href);
    url.searchParams.set('bloc', String(this.graine));
    window.history.replaceState(null, '', url);
    this.recommencer();
  }

  update(_temps: number, delta: number): void {
    this.bilanActuel = this.calculerBilan();
    // Avant le premier mouvement, on est encore au sol : ni chrono ni fatigue
    if (!this.tombe && !this.reussi && this.mouvements > 0) {
      const dt = delta / 1000;
      this.chrono += dt;
      this.force += variationForce(this.bilanActuel, dt);
      this.force = Math.min(this.force, 100);
      if (this.force <= 0) this.chuter();
    }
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

  private types(): Record<Membre, Prise> {
    const t = {} as Record<Membre, Prise>;
    for (const m of MEMBRES) t[m] = PRISES[this.placement[m]];
    return t;
  }

  private calculerBilan(sans?: Membre): Bilan {
    const actifs = sans ? MEMBRES.filter((m) => m !== sans) : MEMBRES;
    return bilan(this.posture, this.appuis(this.placement), this.types(), actifs);
  }

  /** La posture si le membre allait sur cette prise, ou null si c'est hors de portée. */
  private essayer(membre: Membre, prise: Prise): Posture | null {
    if (this.placement[membre] === prise.id) return null;
    const occupants = MEMBRES.filter((m) => m !== membre && this.placement[m] === prise.id).length;
    if (occupants >= MAX_PAR_PRISE) return null;
    const placement = { ...this.placement, [membre]: prise.id };
    return postureApresMouvement(membre, this.appuis(this.placement), this.appuis(placement), this.posture.bassin);
  }

  private choisir(membre: Membre | null): void {
    this.selection = membre;
    this.atteignables.clear();
    if (membre) {
      for (const prise of PRISES) {
        if (this.essayer(membre, prise)) this.atteignables.add(prise.id);
      }
    }
  }

  private clic(x: number, y: number): void {
    // Après une chute, on retente le même bloc ; après une réussite, on passe au suivant
    if (this.tombe) {
      this.recommencer();
      return;
    }
    if (this.reussi) {
      this.changerDeBloc();
      return;
    }
    if (this.anim) return; // on attend la fin du mouvement

    // 1. Un membre est choisi et on clique une prise à portée, même déjà occupée : on y va
    const prise = this.priseSous(x, y);
    if (this.selection && prise && this.atteignables.has(prise.id)) {
      this.deplacer(this.selection, prise);
      return;
    }

    // 2. Clic sur une main ou un pied : on le sélectionne
    const appuis = this.appuis(this.placement);
    let plusProche: Membre | null = null;
    let dMin = RAYON_EXTREMITE;
    for (const m of MEMBRES) {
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

    // 3. Clic sur une prise hors de portée : on le dit
    if (this.selection && prise) {
      this.deplacer(this.selection, prise);
      return;
    }

    // 4. Clic direct sur une prise, sans membre choisi : le jeu prend le membre le plus logique
    if (prise) {
      const membre = this.meilleurMembre(prise);
      if (membre) this.deplacer(membre, prise);
      else this.afficherMessage("Aucune main ni aucun pied n'atteint cette prise d'ici.");
      return;
    }

    // 5. Clic sur le torse : on attrape le bassin pour le déplacer
    if (distanceSegment({ x, y }, this.posture.bassin, this.posture.epaules) <= RAYON_TORSE) {
      this.glisse = true;
      return;
    }

    // 6. Clic ailleurs : on désélectionne
    this.choisir(null);
  }

  private deplacer(membre: Membre, prise: Prise): void {
    const posture = this.essayer(membre, prise);
    if (!posture) {
      this.afficherMessage(`${NOMS_MEMBRES[membre]} : cette prise est hors de portée.`);
      return;
    }
    // Pendant le mouvement, on ne tient que sur 3 appuis : mal placé, ça coûte plus cher
    const sur3 = this.calculerBilan(membre);
    this.force -= coutMouvement(sur3);
    this.anim = {
      membre,
      de: this.positionAffichee(membre, this.appuis(this.placement)),
      vers: { x: 0, y: 0 },
      postureDe: this.posture,
      postureVers: posture,
      debut: this.time.now,
    };
    this.placement[membre] = prise.id;
    this.anim.vers = this.positionAffichee(membre, this.appuis(this.placement));
    this.posture = posture;
    this.mouvements++;
    this.indice = null;
    this.choisir(null);
    this.time.delayedCall(DUREE_MOUVEMENT, () => {
      this.anim = null;
      if (this.tombe) return;
      if (this.force <= 0) this.chuter();
      else if (this.placement.mainG === TOP && this.placement.mainD === TOP) this.gagner();
    });
  }


  /**
   * Membre qui irait le plus naturellement sur cette prise : une main si la prise est
   * au-dessus du bassin, un pied sinon, et parmi eux celui dont le mouvement coûte le moins.
   */
  private meilleurMembre(prise: Prise): Membre | null {
    const haut = prise.y < this.posture.bassin.y;
    const candidats = MEMBRES.filter((m) => this.essayer(m, prise));
    if (candidats.length === 0) return null;
    const estMain = (m: Membre) => m === 'mainG' || m === 'mainD';
    const preferes = candidats.filter((m) => estMain(m) === haut);
    const liste = preferes.length > 0 ? preferes : candidats;
    return liste.reduce((a, b) =>
      coutMouvement(this.calculerBilan(a)) <= coutMouvement(this.calculerBilan(b)) ? a : b,
    );
  }

  /** Cherche une suite de mouvements depuis la position actuelle et montre le premier. */
  private donnerIndice(): void {
    if (this.tombe || this.reussi || this.anim) return;
    const coups = resoudre(PRISES, this.posture, { ...this.placement }, this.force);
    if (!coups || coups.length === 0) {
      this.afficherMessage("Pas d'indice d'ici : recentre ton bassin, ou recommence (R).");
      return;
    }
    this.indice = { ...coups[0], jusqua: this.time.now + 4000 };
    this.choisir(coups[0].membre);
    this.afficherMessage(
      `Indice : ${NOMS_MEMBRES[coups[0].membre].toLowerCase()} sur la prise dorée (encore ${coups.length} mouvement${coups.length > 1 ? 's' : ''} environ).`,
    );
  }

  private gagner(): void {
    this.reussi = true;
    this.glisse = false;
    const score = { mouvements: this.mouvements, temps: Math.round(this.chrono) };
    const nouveau =
      !this.record ||
      score.mouvements < this.record.mouvements ||
      (score.mouvements === this.record.mouvements && score.temps < this.record.temps);
    if (nouveau) {
      this.record = score;
      try {
        localStorage.setItem(CLE_RECORD + this.graine, JSON.stringify(score));
      } catch {
        // stockage indisponible (navigation privée) : tant pis pour le record
      }
    }
    this.texteChute
      .setText(
        `Bloc réussi !\n${score.mouvements} mouvements en ${formaterTemps(score.temps)}` +
          (nouveau ? '\nNouveau record !' : '') +
          '\n\nClique pour un nouveau bloc (R pour rejouer celui-ci)',
      )
      .setVisible(true);
  }

  private survoler(x: number, y: number): void {
    if (this.glisse && !this.tombe) {
      const posture = resoudrePosture(this.appuis(this.placement), { x, y }, 0);
      if (posture) this.posture = posture;
    }

    const prise = this.priseSous(x, y);
    if (prise !== this.survol) {
      this.survol = prise;
      if (prise) {
        const info = TYPES[prise.type];
        this.texteSurvol
          .setText(
            `${info.nom}${prise.taille > 1.1 ? ' (grosse)' : prise.taille < 0.9 ? ' (petite)' : ''}\n${info.description}\n` +
              `Main : ${etoiles(prise.main)}  ${Math.round(prise.main * 100)} %\nPied : ${etoiles(prise.pied)}  ${Math.round(prise.pied * 100)} %`,
          )
          .setVisible(true);
      } else {
        this.texteSurvol.setVisible(false);
      }
    }
    if (prise) {
      const largeur = this.texteSurvol.width;
      const bx = x + 20 + largeur > 1390 ? x - 20 - largeur : x + 20;
      this.texteSurvol.setPosition(bx, y + 20);
    }
  }

  private lacher(): void {
    if (!this.glisse) return;
    this.glisse = false;
    // La portée a changé avec la nouvelle position du bassin
    if (this.selection) this.choisir(this.selection);
  }

  private chuter(): void {
    this.tombe = true;
    this.glisse = false;
    this.debutChute = this.time.now;
    this.force = Math.max(this.force, 0);
    this.choisir(null);
    this.texteChute.setText('Plus de force, chute !\nClique pour retenter ce bloc\n(N pour en changer)').setVisible(true);
    this.cameras.main.shake(250, 0.008);
  }

  private recommencer(): void {
    this.tombe = false;
    this.anim = null;
    this.reussi = false;
    this.glisse = false;
    this.mouvements = 0;
    this.chrono = 0;
    this.choisir(null);
    this.force = 100;
    this.placement = { ...DEPART };
    this.posture = this.postureDepart;
    this.texteChute.setVisible(false);
  }

  private afficherMessage(texte: string): void {
    this.messageTemporaire = { texte, jusqua: this.time.now + 2000 };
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
    const occupants = MEMBRES.filter((autre) => this.placement[autre] === this.placement[m]);
    if (occupants.length < 2) return p;
    // Le premier à gauche, le second à droite (ordre fixe : mains puis pieds, gauche puis droite)
    return { x: p.x + (occupants.indexOf(m) === 0 ? -9 : 9), y: p.y };
  }

  // ---------- Dessin ----------

  private redessiner(): void {
    this.redessinerPrises();
    this.redessinerGrimpeur();
    this.redessinerInterface();
    this.texteStatut.setText(this.statut());
  }

  private statut(): string {
    if (this.tombe) return 'Tu es tombé. Clique pour retenter, ou N pour un nouveau bloc.';
    if (this.reussi) return 'Bravo ! Clique pour un nouveau bloc, ou R pour le refaire en moins de mouvements.';
    if (this.messageTemporaire && this.time.now < this.messageTemporaire.jusqua) return this.messageTemporaire.texte;
    if (this.glisse) return 'Déplace le bassin pour mettre ton poids au-dessus des pieds.';
    if (this.selection) {
      const n = this.atteignables.size;
      const sur3 = this.calculerBilan(this.selection);
      const cout = Math.round(coutMouvement(sur3));
      const conseil =
        sur3.etat === 'bascule'
          ? ' Sans ce membre tu pivotes : recentre ton bassin !'
          : sur3.etat === 'limite'
            ? ' Place ton bassin au-dessus des pieds pour payer moins.'
            : '';
      return n > 0
        ? `${NOMS_MEMBRES[this.selection]} : ${n} prise(s) à portée, ce mouvement coûte ~${cout} % de force.${conseil}`
        : `${NOMS_MEMBRES[this.selection]} : aucune prise à portée d'ici.`;
    }
    if (this.mouvements === 0) return 'But : tenir le TOP à deux mains. Clique une prise pour y aller (H pour un indice).';
    return 'Clique une prise pour y aller, ou choisis d\'abord une main ou un pied. H pour un indice.';
  }

  private redessinerPrises(): void {
    const g = this.gPrises;
    g.clear();
    // Scotch sous les prises de départ et le TOP, comme en salle
    for (const id of [...DEPART_MAINS, TOP]) {
      const p = PRISES[id];
      g.lineStyle(4, 0xffffff, 0.95);
      g.lineBetween(p.x - 26, p.y + 22, p.x - 10, p.y + 28);
      g.lineBetween(p.x + 26, p.y + 22, p.x + 10, p.y + 28);
      if (id === TOP) g.lineBetween(p.x - 8, p.y + 30, p.x + 8, p.y + 30);
    }
    // Indice : anneau doré autour de la prise conseillée
    if (this.indice && this.time.now < this.indice.jusqua) {
      const p = PRISES[this.indice.prise];
      const pulse = 4 * Math.sin(this.time.now / 120);
      g.lineStyle(5, 0xffd166, 1);
      g.strokeCircle(p.x, p.y, RAYON_PRISE + 14 + pulse);
    }
    for (const prise of PRISES) {
      if (this.atteignables.has(prise.id)) {
        g.lineStyle(4, 0xffffff, 0.9);
        g.strokeCircle(prise.x, prise.y, RAYON_PRISE + 8);
      }
      dessinerPrise(g, prise);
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
    const extremites = {} as Record<Membre, { x: number; y: number }>;
    for (const m of MEMBRES) extremites[m] = this.positionAffichee(m, appuis);
    let posture = this.posture;

    // Mouvement en cours : le corps se décale d'abord, puis le membre part en arc vers la prise
    if (this.anim) {
      const t = Math.min((this.time.now - this.anim.debut) / DUREE_MOUVEMENT, 1);
      const tCorps = adoucir(Math.min(t / 0.5, 1));
      const tMembre = adoucir(Math.min(Math.max((t - 0.25) / 0.75, 0), 1));
      const { de, vers, postureDe, postureVers, membre } = this.anim;
      posture = {
        bassin: melanger(postureDe.bassin, postureVers.bassin, tCorps),
        epaules: melanger(postureDe.epaules, postureVers.epaules, tCorps),
      };
      const p = melanger(de, vers, tMembre);
      const ddx = vers.x - de.x;
      const ddy = vers.y - de.y;
      const n = Math.hypot(ddx, ddy) || 1;
      const cote = membre === 'mainG' || membre === 'piedG' ? -1 : 1;
      const arc = Math.sin(Math.PI * tMembre) * 14;
      extremites[membre] = { x: p.x + (-ddy / n) * arc * cote, y: p.y + (ddx / n) * arc * cote };
    }

    // Chute : tout le corps glisse jusqu'au tapis
    if (this.tombe) {
      const t = (this.time.now - this.debutChute) / 1000;
      const plusBas = Math.max(...MEMBRES.map((m) => extremites[m].y), posture.bassin.y + 40);
      const dy = Math.min(0.5 * GRAVITE * t * t, Math.max(0, 905 - plusBas));
      posture = {
        bassin: { x: posture.bassin.x, y: posture.bassin.y + dy },
        epaules: { x: posture.epaules.x, y: posture.epaules.y + dy },
      };
      for (const m of MEMBRES) extremites[m] = { x: extremites[m].x, y: extremites[m].y + dy };
    }

    dessinerGrimpeur(g, posture, { extremites, alpha: this.tombe ? 0.6 : 1, attrape: this.glisse });
    if (this.tombe) return;

    // Anneau d'effort autour de chaque main et pied (vert, orange, rouge)
    const charges = this.bilanActuel.charges;
    for (const m of MEMBRES) {
      const p = extremites[m];
      const choisi = this.selection === m;
      const estMain = m === 'mainG' || m === 'mainD';
      const c = (charges[m] ?? 0) * (estMain ? 1 : 0.5);
      const couleurEffort = c < 0.3 ? 0x4cd964 : c < 0.6 ? 0xffa630 : 0xff4d4d;
      g.lineStyle(choisi ? 4 : 3, couleurEffort, this.tombe ? 0.4 : 0.95);
      g.strokeCircle(p.x, p.y, choisi ? 15 : 12);
      if (choisi) {
        g.lineStyle(2, 0xffffff, 1);
        g.strokeCircle(p.x, p.y, 18);
      }
    }
  }

  private redessinerInterface(): void {
    const g = this.gInterface;
    g.clear();
    // Membre choisi : on montre l'équilibre sur les 3 appuis qui restent pendant le mouvement
    const b = this.selection ? this.calculerBilan(this.selection) : this.bilanActuel;
    const couleurEtat = COULEURS_ETAT[b.etat];

    // Zone des pieds et aplomb du centre de gravité
    if (b.zonePieds && !this.tombe) {
      const appuis = this.appuis(this.placement);
      const piedsRestants = (['piedG', 'piedD'] as Membre[]).filter((m) => m !== this.selection);
      const yPieds = Math.max(...piedsRestants.map((m) => appuis[m].y)) + 22;
      g.lineStyle(6, couleurEtat, 0.8);
      g.lineBetween(b.zonePieds[0] - 4, yPieds, b.zonePieds[1] + 4, yPieds);
      g.lineStyle(2, couleurEtat, 0.8);
      for (let y = b.centre.y + 10; y < yPieds - 6; y += 14) {
        g.lineBetween(b.centre.x, y, b.centre.x, Math.min(y + 7, yPieds - 6));
      }
    }
    // Centre de gravité
    g.fillStyle(0xffffff, 1);
    g.fillCircle(b.centre.x, b.centre.y, 7);
    g.fillStyle(0x000000, 1);
    g.slice(b.centre.x, b.centre.y, 7, 0, Math.PI / 2, false).fillPath();
    g.slice(b.centre.x, b.centre.y, 7, Math.PI, Math.PI * 1.5, false).fillPath();

    // Jauge de force
    const f = Math.max(this.force, 0) / 100;
    g.fillStyle(0x000000, 0.6);
    g.fillRect(160, 20, 240, 20);
    g.fillStyle(f > 0.5 ? 0x4cd964 : f > 0.25 ? 0xffa630 : 0xff4d4d, 1);
    g.fillRect(162, 22, 236 * f, 16);

    this.texteScore.setText(`Mouvements : ${this.mouvements}   ·   Temps : ${formaterTemps(this.chrono)}`);
    this.texteRecord.setText(
      this.record ? `Record sur ce bloc : ${this.record.mouvements} mouvements en ${formaterTemps(this.record.temps)}` : 'Pas encore de record sur ce bloc',
    );
    this.texteEquilibre.setText(this.tombe || this.reussi ? '' : TEXTES_ETAT[b.etat]);
    this.texteEquilibre.setColor('#' + couleurEtat.toString(16).padStart(6, '0'));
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

/** Préhension en 5 étoiles. */
function etoiles(v: number): string {
  const n = Math.max(1, Math.min(5, Math.round(v * 5)));
  return '★'.repeat(n) + '☆'.repeat(5 - n);
}

function adoucir(t: number): number {
  return t * t * (3 - 2 * t);
}

function melanger(a: Point, b: Point, t: number): Point {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function formaterTemps(secondes: number): string {
  const s = Math.floor(secondes);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function lireRecord(graine: number): Record_ | null {
  try {
    const brut = localStorage.getItem(CLE_RECORD + graine);
    return brut ? (JSON.parse(brut) as Record_) : null;
  } catch {
    return null;
  }
}

function distanceSegment(p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy || 1;
  const t = Math.min(Math.max(((p.x - a.x) * dx + (p.y - a.y) * dy) / l2, 0), 1);
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}
