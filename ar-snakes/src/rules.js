// The rules of the game. Nothing here knows about phones, cameras, headsets or 3D:
// the same file can run on one phone, on a server, or behind a headset.

export const SIZE = 5;
export const LAST = SIZE * SIZE;

// from -> { to, kind }
export const JUMPS = {
  4: { to: 15, kind: 'ladder' },
  8: { to: 18, kind: 'ladder' },
  11: { to: 21, kind: 'ladder' },
  12: { to: 2, kind: 'snake' },
  24: { to: 14, kind: 'snake' },
  16: { to: 6, kind: 'dino' },
};

// Squares run left to right, then right to left, like a printed board.
export function cellOf(square) {
  const row = Math.floor((square - 1) / SIZE);
  const i = (square - 1) % SIZE;
  return { row, col: row % 2 ? SIZE - 1 - i : i };
}

export function squareAt(col, row) {
  if (col < 0 || row < 0 || col >= SIZE || row >= SIZE) return null;
  return row * SIZE + (row % 2 ? SIZE - 1 - col : col) + 1;
}

export function newGame(names) {
  if (names.length < 2 || names.length > 4) throw new Error('2 to 4 players');
  return {
    players: names.map((name) => ({ name, square: 1 })),
    turn: 0,
    phase: 'roll', // roll -> walk -> (jump) -> roll ... -> over
    die: null,
    target: null,
    jump: null,
    winner: null,
  };
}

export function rollDie(random = Math.random) {
  return 1 + Math.floor(random() * 6);
}

// The current player rolled `die` and must now walk to `target`.
export function roll(game, die) {
  if (game.phase !== 'roll') throw new Error(`cannot roll during ${game.phase}`);
  if (!Number.isInteger(die) || die < 1 || die > 6) throw new Error('die must be 1 to 6');
  const from = game.players[game.turn].square;
  // Reaching or passing the last square wins, so games end quickly.
  return { ...game, phase: 'walk', die, target: Math.min(from + die, LAST), jump: null };
}

// The device says the current player is standing on `square`.
// Any square other than the target leaves the game unchanged.
export function arrive(game, square) {
  if ((game.phase !== 'walk' && game.phase !== 'jump') || square !== game.target) return game;
  const players = game.players.map((p, i) => (i === game.turn ? { ...p, square } : p));
  if (square === LAST) {
    return { ...game, players, phase: 'over', target: null, jump: null, winner: game.turn };
  }
  const jump = game.phase === 'walk' ? JUMPS[square] : undefined;
  if (jump) return { ...game, players, phase: 'jump', target: jump.to, jump: { from: square, ...jump } };
  return {
    ...game,
    players,
    phase: 'roll',
    turn: (game.turn + 1) % players.length,
    target: null,
    jump: null,
  };
}
