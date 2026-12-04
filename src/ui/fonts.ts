import Phaser from 'phaser';

/** Large titles, names, and buttons. */
export const DISPLAY_FONT = "'StardewValley', 'Silkscreen', sans-serif";

/** Dialogue, hints, counts, and other small UI text. */
export const BODY_FONT = "'Pixelify Sans', 'Silkscreen', sans-serif";

export const phaserHeading: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: DISPLAY_FONT,
  fontSize: '32px',
};

export const phaserBody: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: BODY_FONT,
  fontSize: '16px',
};

/** New Phaser text uses Pixelify Sans unless a style asks for something else. */
export function installPhaserFonts(): void {
  const factory = Phaser.GameObjects.GameObjectFactory.prototype;
  const original = factory.text;
  factory.text = function (x, y, text, style) {
    return original.call(this, x, y, text, { ...phaserBody, ...style });
  };
}
