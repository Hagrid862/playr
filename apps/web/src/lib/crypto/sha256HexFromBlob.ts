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

/**
 * SHA-256 hex digest of a Blob (e.g. File) for deduplicating binary-identical payloads.
 */
export async function sha256HexFromBlob(blob: Blob): Promise<string> {
  const buffer = await blobToArrayBuffer(blob);
  const hash = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

const fileHashes = new WeakMap<File, Promise<string>>();

/**
 * Content identity of a file being imported, read once per file. Undefined outside a secure
 * context, where the server then treats the file as one it has never seen.
 */
export async function getImportFileHash(file: File): Promise<string | undefined> {
  if (!globalThis.crypto?.subtle) return undefined;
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
    const hash = await getImportFileHash(file);
    if (hash) hashes.push(hash);
  }
  return hashes;
}
