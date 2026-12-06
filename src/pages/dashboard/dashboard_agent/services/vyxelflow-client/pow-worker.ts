/**
 * PoW Web Worker — Pure-JS SHA3-256 Solver
 * ==========================================
 * Self-contained SHA3-256 brute-force solver. Zero external dependencies.
 * Runs in a Web Worker thread — UI stays fully responsive.
 *
 * Communication:
 *   Main → Worker: { challenge: PowChallenge }
 *   Worker → Main: { success: true, result, elapsed, nonce } | { success: false, error }
 */

// ─── SHA3-256 (Keccak) — Pure JS ──────────────────────────────────

const RC: bigint[] = [
  0x0000000000000001n, 0x0000000000008082n, 0x800000000000808an,
  0x8000000080008000n, 0x000000000000808bn, 0x0000000080000001n,
  0x8000000080008081n, 0x8000000000008009n, 0x000000000000008an,
  0x0000000000000088n, 0x0000000080008009n, 0x000000008000000an,
  0x000000008000808bn, 0x800000000000008bn, 0x8000000000008089n,
  0x8000000000008003n, 0x8000000000008002n, 0x8000000000000080n,
  0x000000000000800an, 0x800000008000000an, 0x8000000080008081n,
  0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n,
];

const ROFF = [
  [0, 36, 3, 41, 18], [1, 44, 10, 45, 2], [62, 6, 43, 15, 61],
  [28, 55, 25, 21, 56], [27, 20, 39, 8, 14],
];

const MASK64 = 0xFFFFFFFFFFFFFFFFn;

function rotl(v: bigint, s: number): bigint {
  const sh = BigInt(s % 64);
  return ((v << sh) | (v >> (64n - sh))) & MASK64;
}

function keccakF(st: bigint[]): void {
  for (let r = 0; r < 24; r++) {
    // θ step
    const C = [
      st[0] ^ st[5] ^ st[10] ^ st[15] ^ st[20],
      st[1] ^ st[6] ^ st[11] ^ st[16] ^ st[21],
      st[2] ^ st[7] ^ st[12] ^ st[17] ^ st[22],
      st[3] ^ st[8] ^ st[13] ^ st[18] ^ st[23],
      st[4] ^ st[9] ^ st[14] ^ st[19] ^ st[24],
    ];
    for (let x = 0; x < 5; x++) {
      const D = C[(x + 4) % 5] ^ rotl(C[(x + 1) % 5], 1);
      for (let y = 0; y < 25; y += 5) st[x + y] ^= D;
    }
    // ρ + π
    const B = new Array<bigint>(25);
    for (let x = 0; x < 5; x++)
      for (let y = 0; y < 5; y++)
        B[y + ((2 * x + 3 * y) % 5) * 5] = rotl(st[x + y * 5], ROFF[y][x]);
    // χ
    for (let y = 0; y < 25; y += 5)
      for (let x = 0; x < 5; x++)
        st[x + y] = B[x + y] ^ ((~B[(x + 1) % 5 + y] & MASK64) & B[(x + 2) % 5 + y]);
    // ι
    st[0] ^= RC[r];
  }
}

function sha3(data: Uint8Array): string {
  const rate = 136;
  const st = new Array<bigint>(25).fill(0n);
  const padded = new Uint8Array(Math.ceil((data.length + 1) / rate) * rate);
  padded.set(data);
  padded[data.length] = 0x06;
  padded[padded.length - 1] |= 0x80;

  for (let off = 0; off < padded.length; off += rate) {
    for (let i = 0; i < rate; i += 8) {
      let lane = 0n;
      for (let b = 0; b < 8; b++) lane |= BigInt(padded[off + i + b]) << BigInt(b * 8);
      st[(i >> 3)] ^= lane;
    }
    keccakF(st);
  }

  let hex = '';
  for (let i = 0; i < 4; i++)
    for (let b = 0; b < 8; b++)
      hex += Number((st[i] >> BigInt(b * 8)) & 0xFFn).toString(16).padStart(2, '0');
  return hex;
}

// ─── Difficulty Check ──────────────────────────────────────────────

function meetsTarget(hash: string, difficulty: number): boolean {
  const full = Math.floor(difficulty / 8);
  const rem = difficulty % 8;
  for (let i = 0; i < full; i++)
    if (hash.charCodeAt(i * 2) !== 48 || hash.charCodeAt(i * 2 + 1) !== 48) return false;
  if (rem > 0) {
    const byte = parseInt(hash.substring(full * 2, full * 2 + 2), 16);
    if (byte >= (1 << (8 - rem))) return false;
  }
  return true;
}

// ─── Solver Core ───────────────────────────────────────────────────

const MAX_ITER = 20_000_000;
const PROGRESS_INTERVAL = 500_000;
const encoder = new TextEncoder();

self.onmessage = (e: MessageEvent) => {
  const { challenge } = e.data;
  const { algorithm, challenge: ch, salt, difficulty, expire_at, signature } = challenge;

  if (algorithm !== 'DeepSeekHashV1') {
    self.postMessage({ success: false, error: `Unsupported algorithm: ${algorithm}` });
    return;
  }

  const prefix = `${salt}_${expire_at}_`;
  const t0 = performance.now();
  let answer: number | undefined;

  for (let n = 0; n < MAX_ITER; n++) {
    if (meetsTarget(sha3(encoder.encode(`${ch}${prefix}${n}`)), difficulty)) {
      answer = n;
      break;
    }
    if (n > 0 && (n % PROGRESS_INTERVAL) === 0) {
      self.postMessage({ success: false, error: '__progress__', progress: n, elapsed: (performance.now() - t0).toFixed(0) });
    }
  }

  const elapsed = (performance.now() - t0).toFixed(1);

  if (answer === undefined) {
    self.postMessage({ success: false, error: `Exhausted ${MAX_ITER} iterations (${elapsed}ms)` });
    return;
  }

  const result = btoa(JSON.stringify({
    algorithm, challenge: ch, salt, answer, signature,
    target_path: '/api/v0/chat/completion',
  }));

  self.postMessage({ success: true, result, elapsed, nonce: answer });
};
