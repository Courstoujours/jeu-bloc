// Les prises du mur et leurs types.

export type TypePrise = 'bac' | 'reglette' | 'pince' | 'plat';

export interface InfoType {
  nom: string;
  description: string;
  couleur: number;
}

export const TYPES: Record<TypePrise, InfoType> = {
  bac: { nom: 'Bac', description: 'Grosse prise où toute la main rentre : facile à tenir.', couleur: 0xe2702a },
  reglette: { nom: 'Réglette', description: 'Petit rebord pour le bout des doigts : très exigeant.', couleur: 0xd9433a },
  pince: { nom: 'Pince', description: 'Prise à serrer entre le pouce et les doigts.', couleur: 0x7b4fa0 },
  plat: { nom: 'Plat', description: 'Prise arrondie sans rebord : tient par frottement.', couleur: 0x2f8fb5 },
};

/** Préhension moyenne de chaque type (1 = parfaite). Une main et un pied ne tiennent pas pareil. */
export const TENUE: Record<TypePrise, { main: number; pied: number }> = {
  bac: { main: 1.0, pied: 1.0 },
  pince: { main: 0.6, pied: 0.6 },
  plat: { main: 0.45, pied: 0.65 },
  reglette: { main: 0.35, pied: 0.8 },
};

export interface Prise {
  id: number;
  type: TypePrise;
  x: number;
  y: number;
  /** Taille de la prise : 1 = moyenne, plus grosse = plus facile à tenir. */
  taille: number;
  /** Préhension de cette prise pour une main et pour un pied (0 à 1). */
  main: number;
  pied: number;
}

/**
 * Crée une prise : sa préhension part de celle de son type, puis dépend de sa taille
 * (un petit bac tient moins bien qu'un gros bac) et de son relief pour les pieds.
 */
export function creerPrise(id: number, type: TypePrise, x: number, y: number, taille = 1, reliefPied = 1): Prise {
  const borne = (v: number) => Math.round(Math.min(Math.max(v, 0.15), 1) * 100) / 100;
  return {
    id,
    type,
    x,
    y,
    taille,
    main: borne(TENUE[type].main * taille),
    pied: borne(TENUE[type].pied * taille * reliefPied),
  };
}

/**
 * Convention d'un bloc : les prises 0 et 1 sont les départs des mains (marquées « D »),
 * 2 et 3 les départs des pieds, et la dernière est le TOP, à tenir à deux mains.
 */
export const DEPART_MAINS = [0, 1];
export const DEPART_PIEDS = [2, 3];

/** Les prises du bloc en cours (remplacées à chaque nouveau bloc). */
export let PRISES: Prise[] = [];
export let TOP = 0;

export function installerBloc(prises: Prise[]): void {
  PRISES = prises;
  TOP = prises.length - 1;
}

// Le premier bloc, fait à la main : sert de secours si le générateur échoue.
// Les prises sont vissées sur les trous du mur : x = 125 + 50·i, y = 85 + 50·j.
export const BLOC_CLASSIQUE: Prise[] = [
  // Départ
  creerPrise(0, 'bac', 675, 585),
  creerPrise(1, 'bac', 775, 585),
  creerPrise(2, 'reglette', 625, 835),
  creerPrise(3, 'reglette', 825, 835),
  // Milieu
  creerPrise(4, 'pince', 575, 485),
  creerPrise(5, 'plat', 875, 435),
  creerPrise(6, 'reglette', 725, 685),
  creerPrise(7, 'bac', 525, 685),
  creerPrise(8, 'pince', 925, 685),
  // Haut
  creerPrise(9, 'reglette', 675, 385),
  creerPrise(10, 'plat', 525, 285),
  creerPrise(11, 'bac', 775, 235),
];
installerBloc(BLOC_CLASSIQUE);
