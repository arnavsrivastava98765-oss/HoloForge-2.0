import type {
  FlowVizMode,
  OpticalFinishId,
  PresetId,
  StudioMoodId,
} from "../types";

export type VaultSlotId = "A" | "B" | "C";

export interface VaultEntry {
  slot: VaultSlotId;
  savedAt: number;
  preset: PresetId;
  finish: OpticalFinishId;
  mood: StudioMoodId;
  flowMode: FlowVizMode;
  aoaDeg: number;
  speedKmh: number;
  dragCd: number;
  liftToDrag: number;
  thumbnailDataUrl: string;
  /** Compact serialized sculpted vertex buffer for exact geometry restore. */
  positions: Float32Array;
}

const DB_NAME = "holoforge-design-vault";
const STORE_NAME = "slots";
const DB_VERSION = 1;

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable."));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "slot" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Failed to open Vault."));
  });
}

export async function saveVaultSlot(entry: VaultEntry): Promise<void> {
  const db = await openVaultDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(entry);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Failed to save slot."));
  });
  db.close();
}

export async function loadVaultSlots(): Promise<Partial<Record<VaultSlotId, VaultEntry>>> {
  const result: Partial<Record<VaultSlotId, VaultEntry>> = {};
  try {
    const db = await openVaultDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const list = (req.result ?? []) as VaultEntry[];
        for (const item of list) {
          result[item.slot] = item;
        }
        resolve();
      };
      req.onerror = () => reject(req.error);
    });
    db.close();
  } catch {
    // Gracefully return empty vault if storage is blocked in private mode.
  }
  return result;
}
