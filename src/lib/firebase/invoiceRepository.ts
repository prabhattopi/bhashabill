import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  limit,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  getOfflineFirestore,
  ensureAnonymousUser,
  isFirebaseConfigured,
} from '@/lib/firebase/config';
import type { InvoiceDocument } from '@/types/invoice';

const LOCAL_BACKUP_KEY = 'bhashabill_offline_invoices_v1';

function readLocalBackup(): InvoiceDocument[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_BACKUP_KEY);
    return raw ? (JSON.parse(raw) as InvoiceDocument[]) : [];
  } catch {
    return [];
  }
}

function writeLocalBackup(invoices: InvoiceDocument[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_BACKUP_KEY, JSON.stringify(invoices.slice(0, 30)));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Saves an invoice/quotation offline-first:
 * 1. Writes immediately to local backup & Firestore IndexedDB cache.
 * 2. Resolves immediately if offline without blocking the UI spinner,
 *    while Firestore background sync pushes to cloud automatically once online.
 */
export async function saveInvoiceToLedger(
  invoice: InvoiceDocument
): Promise<{ savedOffline: boolean }> {
  const existing = readLocalBackup().filter((item) => item.id !== invoice.id);
  const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;

  const optimisticDoc: InvoiceDocument = {
    ...invoice,
    updatedAt: new Date().toISOString(),
    syncStatus: isOffline ? 'LOCAL_ONLY' : 'SYNCED',
  };

  writeLocalBackup([optimisticDoc, ...existing]);

  if (!isFirebaseConfigured()) {
    return { savedOffline: true };
  }

  const uid = await ensureAnonymousUser();
  if (!uid) {
    return { savedOffline: true };
  }

  const db = getOfflineFirestore();
  const ref = doc(db, 'users', uid, 'invoices', invoice.id);

  const writePromise = setDoc(ref, {
    ...optimisticDoc,
    ownerUid: uid,
  });

  // In offline mode, Firestore queues the write in IndexedDB immediately while
  // the promise waits for network acknowledgment. Race with 1.5s so UI stays instant.
  await Promise.race([
    writePromise,
    new Promise<void>((resolve) => setTimeout(resolve, 1_500)),
  ]);

  return { savedOffline: isOffline };
}

/**
 * Subscribes to the user's invoice ledger with metadata changes enabled so
 * offline pending writes (`LOCAL_ONLY`) flip live to `SYNCED` upon reconnect.
 */
export async function subscribeToUserInvoices(
  onUpdate: (invoices: InvoiceDocument[]) => void
): Promise<Unsubscribe> {
  // Emit local cached copy first for instant 0ms startup
  const initialLocal = readLocalBackup();
  if (initialLocal.length > 0) {
    onUpdate(initialLocal);
  }

  if (!isFirebaseConfigured()) {
    return () => {};
  }

  const uid = await ensureAnonymousUser();
  if (!uid) {
    return () => {};
  }

  const db = getOfflineFirestore();
  const invoicesRef = collection(db, 'users', uid, 'invoices');
  const q = query(invoicesRef, orderBy('createdAt', 'desc'), limit(25));

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      const docs: InvoiceDocument[] = snapshot.docs.map((snap) => {
        const data = snap.data() as InvoiceDocument;
        return {
          ...data,
          id: snap.id,
          syncStatus: snap.metadata.hasPendingWrites ? 'LOCAL_ONLY' : 'SYNCED',
        };
      });

      if (docs.length > 0) {
        writeLocalBackup(docs);
        onUpdate(docs);
      }
    },
    (err) => {
      console.warn('[BhashaBill] Firestore snapshot fallback to local cache:', err);
    }
  );
}

export async function deleteInvoiceFromLedger(invoiceId: string): Promise<void> {
  const filtered = readLocalBackup().filter((item) => item.id !== invoiceId);
  writeLocalBackup(filtered);

  if (!isFirebaseConfigured()) return;
  const uid = await ensureAnonymousUser();
  if (!uid) return;

  const db = getOfflineFirestore();
  const ref = doc(db, 'users', uid, 'invoices', invoiceId);
  await Promise.race([
    deleteDoc(ref),
    new Promise<void>((resolve) => setTimeout(resolve, 1_200)),
  ]);
}