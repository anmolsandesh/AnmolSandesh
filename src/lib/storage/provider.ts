import fs from "node:fs/promises";
import path from "node:path";

export interface StoredFileReceipt {
  storageDriver: "local_disk";
  storageKey: string;
  publicUrl: string;
  persistedToDisk: boolean;
}

export interface MediaStorageProvider {
  isConfigured(): boolean;
  putObject(key: string, bytes: Uint8Array): Promise<StoredFileReceipt>;
  deleteObject(key: string): Promise<void>;
}

/**
 * Resolves and confines a storage key within a root directory to prevent path traversal (`../`).
 */
export function resolveConfinedStoragePath(rootDir: string, storageKey: string): string {
  const sanitizedSegments = storageKey
    .replace(/\\/g, "/")
    .split("/")
    .filter((seg) => seg && seg !== "." && seg !== "..");

  if (sanitizedSegments.length === 0) {
    throw new Error("INVALID_STORAGE_KEY");
  }

  const resolvedRoot = path.resolve(rootDir);
  const resolvedTarget = path.resolve(resolvedRoot, ...sanitizedSegments);
  const prefix = resolvedRoot.endsWith(path.sep)
    ? resolvedRoot
    : `${resolvedRoot}${path.sep}`;

  if (!resolvedTarget.startsWith(prefix)) {
    throw new Error("PATH_TRAVERSAL_BLOCKED");
  }
  return resolvedTarget;
}

/**
 * Hostinger/local persistent filesystem adapter (`MEDIA_STORAGE_ROOT`).
 * Fails cleanly when `MEDIA_STORAGE_ROOT` is not mounted/configured rather than
 * pretending files were persisted inside `.next/` build artifacts.
 */
export function createLocalDiskStorageProvider(
  rootDir = process.env.MEDIA_STORAGE_ROOT?.trim(),
): MediaStorageProvider {
  return {
    isConfigured(): boolean {
      return Boolean(rootDir && rootDir.length > 0);
    },

    async putObject(key: string, bytes: Uint8Array): Promise<StoredFileReceipt> {
      if (!rootDir) {
        throw new Error("STORAGE_NOT_CONFIGURED");
      }
      const normalizedKey = key.replace(/\\/g, "/").replace(/^\/+/, "");
      const targetPath = resolveConfinedStoragePath(rootDir, normalizedKey);
      await fs.mkdir(path.dirname(targetPath), { recursive: true });
      await fs.writeFile(targetPath, bytes);
      return {
        storageDriver: "local_disk",
        storageKey: normalizedKey,
        publicUrl: `/uploads/${normalizedKey}`,
        persistedToDisk: true,
      };
    },

    async deleteObject(key: string): Promise<void> {
      if (!rootDir) return;
      const targetPath = resolveConfinedStoragePath(rootDir, key);
      await fs.rm(targetPath, { force: true });
    },
  };
}

/**
 * Isolated memory storage provider strictly for unit/API tests when persistent disk
 * is unavailable on development hosts.
 */
export function createInMemoryTestStorageProvider(): MediaStorageProvider & {
  hasKey: (key: string) => boolean;
} {
  const store = new Map<string, Uint8Array>();
  return {
    isConfigured: () => true,
    async putObject(key: string, bytes: Uint8Array): Promise<StoredFileReceipt> {
      const normalizedKey = key.replace(/\\/g, "/").replace(/^\/+/, "");
      if (normalizedKey.includes("..")) {
        throw new Error("PATH_TRAVERSAL_BLOCKED");
      }
      store.set(normalizedKey, bytes);
      return {
        storageDriver: "local_disk",
        storageKey: normalizedKey,
        publicUrl: `/uploads/${normalizedKey}`,
        persistedToDisk: false,
      };
    },
    async deleteObject(key: string): Promise<void> {
      store.delete(key.replace(/\\/g, "/").replace(/^\/+/, ""));
    },
    hasKey(key: string): boolean {
      return store.has(key.replace(/\\/g, "/").replace(/^\/+/, ""));
    },
  };
}
