/**
 * An original drawing of a boxy old off-roader, shown bouncing along while a map loads. In a 160 by 90 box.
 * The web app draws the same truck.
 */
export const TRUCK_BOX = { width: 160, height: 90 };

/** Roof rack, then cab, hood, bumpers and spare. */
export const TRUCK_BODY = [
  'M34 12h62v4H34zm4 4h3v6h-3zm50 0h3v6h-3z',
  'M24 22h72l12 20h32q6 0 6 6v18h-12a17 17 0 0 0-34 0H62a17 17 0 0 0-34 0H18V28q0-6 6-6z',
  'M12 30h2a4 4 0 0 1 4 4v20a4 4 0 0 1-4 4h-2a4 4 0 0 1-4-4V34a4 4 0 0 1 4-4z',
  'M144 60h8a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2z',
];

export const TRUCK_GLASS = 'M28 28h22v15H28zm27 0h19v15H55zm24 0h15l9 15H79z';

/** Each wheel turns about its own center. */
export const WHEEL = { centers: [45, 113], y: 68, radius: 14 };

/** The spokes, around a wheel centered at 0,0. */
export const WHEEL_SPOKES = 'M-2-10h4v20h-4z M-10-2h20v4h-20z';

/** Said while something loads. Nothing here may sound like a fact about a trail. */
export const LOADING_LINES = [
  'No whining.',
  'Airing down…',
  'Checking the winch…',
];
