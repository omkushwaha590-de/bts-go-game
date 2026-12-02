import type { BtsMember } from '../data/btsData';
import { getMedia } from './mediaStore';

const CUSTOM_CHARS_STORAGE_KEY = 'army_radar_custom_characters_v1';
const MEDIA_OVERRIDES_STORAGE_KEY = 'army_radar_media_overrides_v2';
const IDB_NAME = 'army_radar_media_db';
const IDB_STORE = 'audio_blobs';
const IDB_VERSION = 1;

export interface CharacterMediaOverride {
  extraPhotoKeys: string[];
  customAudioUrl?: string;
  customSongTitle?: string;
}

export type CharacterMediaMap = Record<string, CharacterMediaOverride | undefined>;

export function loadCustomCharacters(): BtsMember[] {
  try {
    const raw = localStorage.getItem(CUSTOM_CHARS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as BtsMember[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomCharacters(characters: BtsMember[]): void {
  try {
    localStorage.setItem(CUSTOM_CHARS_STORAGE_KEY, JSON.stringify(characters));
  } catch {
    // Ignore quota errors
  }
}

export function loadMediaOverrides(): CharacterMediaMap {
  try {
    const raw = localStorage.getItem(MEDIA_OVERRIDES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as CharacterMediaMap) : {};
  } catch {
    return {};
  }
}

export function saveMediaOverrides(overrides: CharacterMediaMap): void {
  try {
    localStorage.setItem(MEDIA_OVERRIDES_STORAGE_KEY, JSON.stringify(overrides));
  } catch {
    // Ignore quota errors
  }
}

export function getMemberPhotoCount(
  member: BtsMember,
  overrides: CharacterMediaMap
): number {
  const extraCount = overrides[member.id]?.extraPhotoKeys?.length ?? 0;
  return (member.photoPath ? 1 : 0) + extraCount;
}

export async function resolveMemberPhotoPool(
  member: BtsMember,
  overrides: CharacterMediaMap
): Promise<string[]> {
  const keys = overrides[member.id]?.extraPhotoKeys ?? [];
  const resolvedExtras = await Promise.all(
    keys.map((key) => getMedia<string>(key))
  );
  return [
    member.photoPath,
    ...resolvedExtras.filter((v): v is string => typeof v === 'string' && v.length > 0),
  ].filter(Boolean);
}

export function getMemberAudioPath(
  member: BtsMember,
  overrides: CharacterMediaMap
): string {
  return overrides[member.id]?.customAudioUrl || member.audioPath;
}

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not supported'));
      return;
    }
    const request = indexedDB.open(IDB_NAME, IDB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function saveAudioBlobToIdb(key: string, blob: Blob): Promise<void> {
  const db = await openMediaDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(blob, key);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to save audio blob'));
    };
  });
}

export async function getAudioBlobFromIdb(key: string): Promise<Blob | null> {
  try {
    const db = await openMediaDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as Blob | undefined) ?? null);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return null;
  }
}

export async function deleteAudioBlobFromIdb(key: string): Promise<void> {
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(key);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // Ignore cleanup errors
  }
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

/**
 * Resizes and compresses an uploaded image file via an offscreen HTML5 canvas
 * (max width 450px, JPEG quality 0.82) so it fits cleanly in localStorage.
 */
export function compressImageToDataUrl(
  file: File,
  maxWidth = 450,
  quality = 0.82
): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const targetWidth = Math.round(img.width * scale);
        const targetHeight = Math.round(img.height * scale);

        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('Canvas 2D context unavailable'));
          return;
        }

        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        URL.revokeObjectURL(objectUrl);
        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Failed to load selected image'));
    };

    img.src = objectUrl;
  });
}
