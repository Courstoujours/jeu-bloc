// Les prises du mur et leurs types.

export type TypePrise = 'bac' | 'reglette' | 'pince' | 'plat';

export interface InfoType {
  nom: string;
  description: string;
  couleur: number;
}

export const TYPES: Record<TypePrise, InfoType> = {
  bac: { nom: 'Bac', description: 'Grosse prise où toute la main rentre : facile à tenir.', couleur: 0x3fa34d },
  reglette: { nom: 'Réglette', description: 'Petit rebord pour le bout des doigts : très exigeant.', couleur: 0xd64545 },
  pince: { nom: 'Pince', description: 'Prise à serrer entre le pouce et les doigts.', couleur: 0xe8b630 },
  plat: { nom: 'Plat', description: 'Prise arrondie sans rebord : tient par frottement.', couleur: 0x3d7bd9 },
};

export interface Prise {
  id: number;
  type: TypePrise;
  x: number;
  y: number;
}

/** Prises de départ des mains (marquées « D ») et prise finale à tenir à deux mains. */
export const DEPART_MAINS = [0, 1];
export const TOP = 11;

// Les prises sont vissées sur les trous du mur : x = 125 + 50·i, y = 85 + 50·j.
export const PRISES: Prise[] = [
  // Départ
  { id: 0, type: 'bac', x: 675, y: 585 },
  { id: 1, type: 'bac', x: 775, y: 585 },
  { id: 2, type: 'reglette', x: 625, y: 835 },
  { id: 3, type: 'reglette', x: 825, y: 835 },
  // Milieu
  { id: 4, type: 'pince', x: 575, y: 485 },
  { id: 5, type: 'plat', x: 875, y: 435 },
  { id: 6, type: 'reglette', x: 725, y: 685 },
  { id: 7, type: 'bac', x: 525, y: 685 },
  { id: 8, type: 'pince', x: 925, y: 685 },
  // Haut
  { id: 9, type: 'reglette', x: 675, y: 385 },
  { id: 10, type: 'plat', x: 525, y: 285 },
  { id: 11, type: 'bac', x: 775, y: 235 },
];
