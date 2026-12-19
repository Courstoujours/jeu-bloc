// L'interface HTML autour du jeu (jauge, compteurs, boutons, messages),
// en panneaux de verre dépoli. Le canevas Phaser ne dessine que le mur et le grimpeur.

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export type EtatEquilibre = 'stable' | 'limite' | 'bascule' | 'vide';

export const ui = {
  force(valeur: number): void {
    const v = Math.max(0, Math.min(100, valeur));
    const jauge = $('jauge');
    jauge.style.width = `${v}%`;
    jauge.classList.toggle('moyen', v <= 50 && v > 25);
    jauge.classList.toggle('bas', v <= 25);
    $('force').textContent = `${Math.round(v)} %`;
  },

  score(texte: string, record: string): void {
    $('score').textContent = texte;
    $('record').textContent = record;
  },

  equilibre(etat: EtatEquilibre, texte: string): void {
    const p = $('equilibre');
    p.className = `pastille ${etat}`;
    p.textContent = texte;
  },

  bloc(texte: string): void {
    $('bloc').textContent = texte;
  },

  statut(texte: string): void {
    const s = $('statut');
    if (s.textContent !== texte) s.textContent = texte;
  },

  /** Info-bulle près du pointeur. Le contenu est construit en DOM (pas de HTML injecté). */
  bulle(lignes: { titre: string; description: string; main: [string, number]; pied: [string, number] } | null, x = 0, y = 0): void {
    const b = $('bulle');
    if (!lignes) {
      b.hidden = true;
      return;
    }
    b.replaceChildren();
    const titre = document.createElement('strong');
    titre.textContent = lignes.titre;
    const desc = document.createElement('div');
    desc.textContent = lignes.description;
    b.append(titre, desc);
    for (const [nom, [etoiles, pct]] of [['Main', lignes.main], ['Pied', lignes.pied]] as const) {
      const l = document.createElement('div');
      const e = document.createElement('span');
      e.className = 'etoiles';
      e.textContent = etoiles;
      l.append(`${nom} : `, e, ` ${pct} %`);
      b.append(l);
    }
    b.hidden = false;
    // Position dans la carte, en restant dedans
    const carte = b.parentElement!.getBoundingClientRect();
    const largeur = b.offsetWidth;
    const hauteur = b.offsetHeight;
    let bx = x - carte.left + 18;
    let by = y - carte.top + 18;
    if (bx + largeur > carte.width - 8) bx = x - carte.left - 18 - largeur;
    if (by + hauteur > carte.height - 8) by = y - carte.top - 18 - hauteur;
    b.style.left = `${bx}px`;
    b.style.top = `${by}px`;
  },

  fenetre(contenu: { titre: string; texte: string } | null): void {
    const f = $('fenetre');
    if (!contenu) {
      f.hidden = true;
      return;
    }
    $('fenetre-titre').textContent = contenu.titre;
    $('fenetre-texte').textContent = contenu.texte;
    f.hidden = false;
  },

  /** Branche les boutons sur les actions du jeu. */
  brancher(actions: { indice: () => void; rejouer: () => void; nouveau: () => void }): void {
    const lier = (id: string, f: () => void) =>
      $(id).addEventListener('click', (e) => {
        e.stopPropagation();
        (e.currentTarget as HTMLElement).blur(); // pour que R, N, H restent au jeu
        f();
      });
    lier('b-indice', actions.indice);
    lier('b-rejouer', actions.rejouer);
    lier('b-nouveau', actions.nouveau);
    lier('f-rejouer', actions.rejouer);
    lier('f-nouveau', actions.nouveau);
  },
};
