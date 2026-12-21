async function blobToArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') {
    return blob.arrayBuffer();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/** How much of a file the fallback reads at a time, so the page stays responsive. */
const FALLBACK_CHUNK_BYTES = 4 * 1024 * 1024;

/**
 * `crypto.subtle` exists only in a secure context, and a self-hosted instance is often opened
 * over plain HTTP from another computer. Loaded only there.
 */
async function sha256HexWithoutSubtle(blob: Blob): Promise<string> {
  const { sha256 } = await import('@noble/hashes/sha2');
  const hash = sha256.create();
  for (let start = 0; start < blob.size; start += FALLBACK_CHUNK_BYTES) {
    const chunk = await blobToArrayBuffer(blob.slice(start, start + FALLBACK_CHUNK_BYTES));
    hash.update(new Uint8Array(chunk));
  }
  return toHex(hash.digest());
}

/**
 * SHA-256 hex digest of a Blob (e.g. File) for deduplicating binary-identical payloads.
 */
export async function sha256HexFromBlob(blob: Blob): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    return sha256HexWithoutSubtle(blob);
  }
  const buffer = await blobToArrayBuffer(blob);
  const hash = await crypto.subtle.digest('SHA-256', buffer);
  return toHex(new Uint8Array(hash));
}

const fileHashes = new WeakMap<File, Promise<string>>();

/** Content identity of a file being imported, read once per file. */
export function getImportFileHash(file: File): Promise<string> {
  let hash = fileHashes.get(file);
  if (!hash) {
    hash = sha256HexFromBlob(file);
    // A read that failed (a moved file, say) is tried again next time.
    hash.catch(() => fileHashes.delete(file));
    fileHashes.set(file, hash);
  }
  return hash;
}

/** One at a time: each file is held in memory while it is hashed. */
export async function getImportFileHashes(files: File[]): Promise<string[]> {
  const hashes: string[] = [];
  for (const file of files) {
    hashes.push(await getImportFileHash(file));
  }
  return hashes;
}
