import Phaser from 'phaser';
import { MurScene, CADRE } from './MurScene';

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'jeu',
  width: CADRE.largeur,
  height: CADRE.hauteur,
  transparent: true, // le verre de la carte se voit autour du mur
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [MurScene],
});
