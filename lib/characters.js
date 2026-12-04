// The characters players pick from when they join. Each one's picture is
// client/public/characters/<id>.webp. Shared by the server (which checks picks) and the screens.

export const CHARACTERS = [
  { id: 'acorn-fox', name: 'Acorn fox' },
  { id: 'star-bear', name: 'Star bear' },
  { id: 'raincoat-frog', name: 'Raincoat frog' },
  { id: 'raccoon', name: 'Raccoon' },
  { id: 'diver-penguin', name: 'Diver penguin' },
  { id: 'cinnamon', name: 'Cinnamon' },
  { id: 'chick', name: 'Chick' },
  { id: 'axolotl', name: 'Axolotl' },
  { id: 'sprout', name: 'Sprout' },
  { id: 'pudding', name: 'Pudding' },
  { id: 'pea', name: 'Pea' },
  { id: 'marshmallow', name: 'Marshmallow' },
  { id: 'jellyfish', name: 'Jellyfish' },
  { id: 'tart-cat', name: 'Tart cat' },
  { id: 'bat', name: 'Bat' },
  { id: 'clover', name: 'Clover' },
];

export const characterById = (id) => CHARACTERS.find((c) => c.id === id) ?? null;
