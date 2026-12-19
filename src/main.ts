import Phaser from 'phaser';
import { MurScene } from './MurScene';

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'jeu',
  width: 1400,
  height: 1000,
  backgroundColor: '#1d1f24',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [MurScene],
});
