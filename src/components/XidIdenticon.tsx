import { useEffect, useState } from "react";

const SHAPES = {
  I: [[0, 0], [1, 0], [2, 0], [3, 0]],
  O: [[0, 0], [1, 0], [0, 1], [1, 1]],
  T: [[1, 0], [0, 1], [1, 1], [2, 1]],
  S: [[1, 0], [2, 0], [0, 1], [1, 1]],
  Z: [[0, 0], [1, 0], [1, 1], [2, 1]],
  J: [[0, 0], [0, 1], [1, 1], [2, 1]],
  L: [[2, 0], [0, 1], [1, 1], [2, 1]],
} as const;

const COLORS: Record<keyof typeof SHAPES, string> = {
  I: "#ff0000",
  O: "#ff8000",
  T: "#ffff00",
  S: "#00ff00",
  Z: "#0000ff",
  J: "#4b0082",
  L: "#8b00ff",
};

function allOrientations() {
  const out: Array<{ name: keyof typeof SHAPES; coords: number[][] }> = [];
  for (const [name, shape] of Object.entries(SHAPES) as Array<[keyof typeof SHAPES, readonly (readonly [number, number])[]]>) {
    const seen = new Set<string>();
    let cur = shape.map(([x, y]) => [x, y]);
    for (let rotation = 0; rotation < 4; rotation++) {
      const rotated = cur.map(([x, y]) => [y, -x]);
      const mx = Math.min(...rotated.map(([x]) => x));
      const my = Math.min(...rotated.map(([, y]) => y));
      const normalized = rotated
        .map(([x, y]) => [x - mx, y - my])
        .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const key = JSON.stringify(normalized);
      if (!seen.has(key)) {
        seen.add(key);
        out.push({ name, coords: normalized });
      }
      cur = rotated;
    }
  }
  return out;
}

const ALL = allOrientations();

class RNG {
  private state: Uint32Array;

  constructor(bytes: Uint8Array) {
    this.state = new Uint32Array(4);
    for (let i = 0; i < 4; i++) {
      const offset = i * 4;
      this.state[i] = (
        (bytes[offset] << 24)
        | (bytes[offset + 1] << 16)
        | (bytes[offset + 2] << 8)
        | bytes[offset + 3]
      ) >>> 0;
      if (this.state[i] === 0) this.state[i] = (0x9e3779b9 + i) >>> 0;
    }
  }

  next() {
    let t = this.state[3];
    t ^= t << 11;
    t ^= t >>> 8;
    this.state[3] = this.state[2];
    this.state[2] = this.state[1];
    this.state[1] = this.state[0];
    const s0 = this.state[0];
    t ^= s0;
    t ^= s0 >>> 19;
    this.state[0] = t >>> 0;
    return (this.state[0] >>> 0) / 0x100000000;
  }

  nextInt(max: number) {
    return Math.floor(this.next() * max);
  }

  shuffle<T>(items: T[]) {
    const shuffled = [...items];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = this.nextInt(i + 1);
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }
}

async function hmacSha256(key: string, data: string) {
  const encoder = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(data)));
}

const ANCHORED = ALL.map(({ name, coords }) => {
  let anchorX = coords[0][0];
  let anchorY = coords[0][1];
  for (const [x, y] of coords) {
    if (y < anchorY || (y === anchorY && x < anchorX)) {
      anchorX = x;
      anchorY = y;
    }
  }
  return { name, coords, anchorX, anchorY };
});

const TILE_ATTEMPTS = 3;
const TILE_BUDGET = 2500;
const RELAXED_CAP = 50000;

function solvePieces(size: number, rng: RNG, enforceAdjacency: boolean, budget: number) {
  const board: Array<Array<keyof typeof SHAPES | null>> = Array.from(
    { length: size },
    () => Array<keyof typeof SHAPES | null>(size).fill(null),
  );
  const pieces: Array<{ name: keyof typeof SHAPES; cells: number[][] }> = [];
  let steps = 0;
  let dead = false;

  const regionsOk = () => {
    const seen = new Uint8Array(size * size);
    for (let i = 0; i < size * size; i++) {
      const row = Math.floor(i / size);
      const column = i % size;
      if (board[row][column] !== null || seen[i]) continue;
      const stack = [i];
      seen[i] = 1;
      let regionSize = 0;
      while (stack.length) {
        const position = stack.pop()!;
        const currentRow = Math.floor(position / size);
        const currentColumn = position % size;
        regionSize++;
        for (const [rowOffset, columnOffset] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
          const nextRow = currentRow + rowOffset;
          const nextColumn = currentColumn + columnOffset;
          if (nextRow >= 0 && nextRow < size && nextColumn >= 0 && nextColumn < size) {
            const nextPosition = nextRow * size + nextColumn;
            if (board[nextRow][nextColumn] === null && !seen[nextPosition]) {
              seen[nextPosition] = 1;
              stack.push(nextPosition);
            }
          }
        }
      }
      if (regionSize % 4) return false;
    }
    return true;
  };

  const solve = (): boolean => {
    if (dead) return false;
    let position = -1;
    for (let i = 0; i < size * size; i++) {
      const row = Math.floor(i / size);
      const column = i % size;
      if (board[row][column] === null) {
        position = i;
        break;
      }
    }
    if (position < 0) return true;

    const row = Math.floor(position / size);
    const column = position % size;
    const candidates: Array<{ name: keyof typeof SHAPES; cells: number[][] }> = [];

    for (const { name, coords, anchorX, anchorY } of ANCHORED) {
      let valid = true;
      const cells: number[][] = [];
      for (const [dx, dy] of coords) {
        const nextRow = row + dy - anchorY;
        const nextColumn = column + dx - anchorX;
        if (
          nextRow < 0
          || nextRow >= size
          || nextColumn < 0
          || nextColumn >= size
          || board[nextRow][nextColumn] !== null
        ) {
          valid = false;
          break;
        }
        cells.push([nextRow, nextColumn]);
      }
      if (!valid) continue;

      if (enforceAdjacency) {
        const cellSet = new Set(cells.map(([nextRow, nextColumn]) => nextRow * size + nextColumn));
        for (const [nextRow, nextColumn] of cells) {
          for (const [rowOffset, columnOffset] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
            const adjacentRow = nextRow + rowOffset;
            const adjacentColumn = nextColumn + columnOffset;
            if (
              adjacentRow >= 0
              && adjacentRow < size
              && adjacentColumn >= 0
              && adjacentColumn < size
              && board[adjacentRow][adjacentColumn] === name
              && !cellSet.has(adjacentRow * size + adjacentColumn)
            ) {
              valid = false;
              break;
            }
          }
          if (!valid) break;
        }
      }
      if (valid) candidates.push({ name, cells });
    }

    for (const { name, cells } of rng.shuffle(candidates)) {
      steps++;
      if (steps > budget) {
        dead = true;
        return false;
      }
      for (const [nextRow, nextColumn] of cells) board[nextRow][nextColumn] = name;
      pieces.push({ name, cells });
      if (regionsOk() && solve()) return true;
      pieces.pop();
      for (const [nextRow, nextColumn] of cells) board[nextRow][nextColumn] = null;
      if (dead) return false;
    }
    return false;
  };

  return solve() && !dead ? board : null;
}

function tilePieces(size: number, rng: RNG) {
  for (let attempt = 0; attempt < TILE_ATTEMPTS; attempt++) {
    const board = solvePieces(size, rng, true, TILE_BUDGET);
    if (board) return board;
  }
  return solvePieces(size, rng, false, RELAXED_CAP);
}

export async function createXidIdenticon(identity: string) {
  if (!identity) return null;
  const rng = new RNG(await hmacSha256(identity, "xcoin-identicon-v1"));
  return tilePieces(12, rng);
}

export function XidIdenticon({
  identity,
  className = "h-10 w-10",
}: {
  identity?: string;
  className?: string;
}) {
  const [board, setBoard] = useState<Array<Array<keyof typeof SHAPES | null>> | null>(null);

  useEffect(() => {
    let active = true;
    setBoard(null);

    if (!identity) return () => {
      active = false;
    };

    void createXidIdenticon(identity).then((result) => {
      if (active) setBoard(result);
    }).catch(() => {
      if (active) setBoard(null);
    });

    return () => {
      active = false;
    };
  }, [identity]);

  const cells = board
    ? board.flatMap((row, rowIndex) => row.map((piece, columnIndex) => (
      piece ? (
        <rect
          key={`${rowIndex}-${columnIndex}`}
          x={columnIndex}
          y={rowIndex}
          width="1"
          height="1"
          fill={COLORS[piece]}
        />
      ) : null
    )))
    : null;

  return (
    <svg
      className={className}
      viewBox="0 0 12 12"
      role="img"
      aria-label="XID identity identicon"
      shapeRendering="crispEdges"
    >
      {cells}
    </svg>
  );
}
