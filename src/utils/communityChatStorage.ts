import { CommunityChatMessage } from '../types';

export const CHAT_STORAGE_KEY = 'diaba_community_chat_permanent_archive_v2';
export const CHAT_BACKUP_STORAGE_KEY = 'diaba_community_chat_backup_archive_v2';
const LEGACY_CHAT_KEYS = [
  'diaba_community_chat_permanent_archive_v1',
  'diaba_community_chat_messages',
  'diaba_chat_messages_cache'
];
const DELETED_MSG_KEY = 'diaba_community_chat_deleted_ids_v2';
const LAST_CLEARED_AT_KEY = 'diaba_community_chat_last_cleared_at_v2';
const LAST_SYNC_KEY = 'diaba_community_chat_last_sync_time';

const IDB_NAME = 'DiabaCommunityChatArchiveDB';
const IDB_VERSION = 1;
const IDB_STORE = 'chat_messages_store';
const IDB_ARCHIVE_KEY = 'permanent_chat_history';

/**
 * Helper to open IndexedDB for permanent cross-update message backup.
 */
const openChatIndexedDB = (): Promise<IDBDatabase | null> => {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
};

/**
 * Saves the chat message list to IndexedDB as an extra persistence layer across app updates.
 */
const saveToChatIndexedDB = async (messages: CommunityChatMessage[]): Promise<void> => {
  const db = await openChatIndexedDB();
  if (!db) return;
  try {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    const store = tx.objectStore(IDB_STORE);
    store.put(messages, IDB_ARCHIVE_KEY);
  } catch {
    // Ignore IDB write errors
  }
};

/**
 * Hydrates chat messages from IndexedDB if localStorage was partially cleared during an update,
 * merging with current localStorage messages.
 */
export const hydrateChatMessagesFromIndexedDB = async (): Promise<CommunityChatMessage[]> => {
  const local = loadLocalChatMessages();
  const db = await openChatIndexedDB();
  if (!db) return local;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const getReq = store.get(IDB_ARCHIVE_KEY);
      getReq.onsuccess = () => {
        const idbMessages = Array.isArray(getReq.result) ? getReq.result : [];
        if (idbMessages.length > 0) {
          const merged = mergeChatMessages(local, idbMessages);
          if (merged.length > local.length) {
            saveLocalChatMessages(merged);
          }
          resolve(merged);
        } else {
          if (local.length > 0) {
            saveToChatIndexedDB(local);
          }
          resolve(local);
        }
      };
      getReq.onerror = () => resolve(local);
    } catch {
      resolve(local);
    }
  });
};

/**
 * Gets the timestamp of the last explicit Admin "Clear Chat" action, if any.
 */
export const getLocalChatLastClearedAt = (): number => {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = localStorage.getItem(LAST_CLEARED_AT_KEY);
    if (!raw) return 0;
    const t = new Date(raw).getTime();
    return !isNaN(t) && t > 0 ? t : 0;
  } catch {
    return 0;
  }
};

/**
 * Synchronizes the server's lastClearedAt timestamp so explicitly cleared messages do not resurrect,
 * while messages after that timestamp remain permanently preserved.
 */
export const syncServerChatClearedAt = (lastClearedAtIso?: string | null): void => {
  if (typeof window === 'undefined' || !lastClearedAtIso) return;
  try {
    const incomingTime = new Date(lastClearedAtIso).getTime();
    if (isNaN(incomingTime) || incomingTime <= 0) return;
    const currentCleared = getLocalChatLastClearedAt();
    if (incomingTime > currentCleared) {
      localStorage.setItem(LAST_CLEARED_AT_KEY, new Date(incomingTime).toISOString());
      // Filter existing cached messages against the new admin clear timestamp
      const current = loadLocalChatMessages();
      const filtered = current.filter(m => {
        if (!m || !m.timestamp) return false;
        if (m.isPinned || m.id === 'announcement-welcome-system') return true;
        const msgTime = new Date(m.timestamp).getTime();
        return !isNaN(msgTime) && msgTime >= incomingTime;
      });
      if (filtered.length !== current.length) {
        writeRawChatStorage(filtered);
      }
    }
  } catch (e) {
    console.warn('[CommunityChatStorage] Failed to sync lastClearedAt:', e);
  }
};

/**
 * Internal helper to write directly to primary, backup, and IndexedDB stores.
 */
const writeRawChatStorage = (uniqueList: CommunityChatMessage[]): void => {
  if (typeof window === 'undefined') return;
  try {
    const json = JSON.stringify(uniqueList);
    localStorage.setItem(CHAT_STORAGE_KEY, json);
    localStorage.setItem(CHAT_BACKUP_STORAGE_KEY, json);
    localStorage.setItem(LAST_SYNC_KEY, new Date().toISOString());
    saveToChatIndexedDB(uniqueList);
  } catch (e) {
    console.warn('[CommunityChatStorage] Failed to write raw chat storage:', e);
  }
};

/**
 * Safely loads locally cached community chat messages from primary, backup, and legacy keys.
 * Preserves all chat history on the client side across software updates and restarts.
 */
export const loadLocalChatMessages = (): CommunityChatMessage[] => {
  if (typeof window === 'undefined') return [];
  try {
    const deletedIds = getLocalDeletedMessageIds();
    const lastClearedAt = getLocalChatLastClearedAt();
    const map = new Map<string, CommunityChatMessage>();

    const keysToRead = [CHAT_STORAGE_KEY, CHAT_BACKUP_STORAGE_KEY, ...LEGACY_CHAT_KEYS];
    for (const key of keysToRead) {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) continue;
        for (const m of parsed) {
          if (!m || !m.id || !m.text || !m.timestamp) continue;
          if (deletedIds.has(m.id)) continue;
          const msgTime = new Date(m.timestamp).getTime();
          if (
            lastClearedAt > 0 &&
            !m.isPinned &&
            m.id !== 'announcement-welcome-system' &&
            !isNaN(msgTime) &&
            msgTime < lastClearedAt
          ) {
            continue;
          }
          const existing = map.get(m.id);
          if (existing) {
            map.set(m.id, {
              ...existing,
              ...m,
              viewsCount: Math.max(m.viewsCount || 0, existing.viewsCount || 0) || 1,
              reactions: m.reactions || existing.reactions || {}
            });
          } else {
            map.set(m.id, m);
          }
        }
      } catch {
        // Ignore malformed legacy entry
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      const ta = new Date(a.timestamp).getTime() || 0;
      const tb = new Date(b.timestamp).getTime() || 0;
      return ta - tb;
    });
  } catch (e) {
    console.warn('[CommunityChatStorage] Failed to load local chat messages:', e);
    return [];
  }
};

/**
 * Saves chat messages to persistent local storage and IndexedDB.
 * By default (forceReplace = false), it merges with existing local history so that
 * an app update or server container restart NEVER wipes out previously saved user messages.
 */
export const saveLocalChatMessages = (
  messages: CommunityChatMessage[],
  forceReplace: boolean = false
): CommunityChatMessage[] => {
  if (typeof window === 'undefined' || !Array.isArray(messages)) return [];
  try {
    const deletedIds = getLocalDeletedMessageIds();
    const lastClearedAt = getLocalChatLastClearedAt();
    const map = new Map<string, CommunityChatMessage>();

    // Always preserve existing local history unless explicitly force-replaced (e.g. Admin Clear Chat)
    if (!forceReplace) {
      const existingLocal = loadLocalChatMessages();
      for (const existing of existingLocal) {
        if (existing && existing.id && !deletedIds.has(existing.id)) {
          map.set(existing.id, existing);
        }
      }
    }

    for (const msg of messages) {
      if (!msg || !msg.id || !msg.text || !msg.timestamp) continue;
      if (deletedIds.has(msg.id)) continue;
      const msgTime = new Date(msg.timestamp).getTime();
      if (
        lastClearedAt > 0 &&
        !msg.isPinned &&
        msg.id !== 'announcement-welcome-system' &&
        !isNaN(msgTime) &&
        msgTime < lastClearedAt
      ) {
        continue;
      }
      const prev = map.get(msg.id);
      if (prev) {
        // Merge viewerDetails
        let mergedViewerDetails = prev.viewerDetails;
        if (msg.viewerDetails && msg.viewerDetails.length > 0) {
          const vdMap = new Map<string, any>();
          (prev.viewerDetails || []).forEach(v => {
            if (v) vdMap.set(v.userId || v.userName || v.userEmail || '', v);
          });
          msg.viewerDetails.forEach(v => {
            if (v) {
              const k = v.userId || v.userName || v.userEmail || '';
              const ex = vdMap.get(k);
              vdMap.set(k, ex ? { ...ex, ...v } : v);
            }
          });
          mergedViewerDetails = Array.from(vdMap.values());
        }

        map.set(msg.id, {
          ...prev,
          ...msg,
          viewsCount: Math.max(msg.viewsCount || 0, prev.viewsCount || 0) || 1,
          viewerDetails: mergedViewerDetails,
          reactions: msg.reactions || prev.reactions || {},
          isPinned: typeof msg.isPinned === 'boolean' ? msg.isPinned : prev.isPinned
        });
      } else {
        map.set(msg.id, msg);
      }
    }

    // If there are real user messages in the archive, do not let a newly generated placeholder
    // welcome message overwrite or clutter if it wasn't there before, or keep it sorted properly
    const uniqueList = Array.from(map.values()).sort((a, b) => {
      const ta = new Date(a.timestamp).getTime() || 0;
      const tb = new Date(b.timestamp).getTime() || 0;
      return ta - tb;
    });

    writeRawChatStorage(uniqueList);
    return uniqueList;
  } catch (e) {
    console.warn('[CommunityChatStorage] Failed to save local chat messages:', e);
    return messages;
  }
};

/**
 * Gets the set of message IDs deleted by administrator or user.
 */
export const getLocalDeletedMessageIds = (): Set<string> => {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(DELETED_MSG_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
};

/**
 * Synchronizes deleted message IDs from the server, permanently scrubbing them
 * from local browser storage so they can never resurrect or trigger old notifications.
 */
export const syncServerDeletedMessageIds = (serverDeletedIds: string[]): void => {
  if (typeof window === 'undefined' || !Array.isArray(serverDeletedIds) || serverDeletedIds.length === 0) return;
  try {
    const localDeleted = getLocalDeletedMessageIds();
    let hasNew = false;
    for (const id of serverDeletedIds) {
      if (id && typeof id === 'string' && !localDeleted.has(id)) {
        localDeleted.add(id);
        hasNew = true;
      }
    }
    if (hasNew) {
      // Keep maximum 2000 deleted IDs to prevent unbounded storage
      const trimmed = Array.from(localDeleted).slice(-2000);
      localStorage.setItem(DELETED_MSG_KEY, JSON.stringify(trimmed));

      // Scrub from saved local messages
      const current = loadLocalChatMessages();
      const filtered = current.filter(m => !localDeleted.has(m.id));
      writeRawChatStorage(filtered);
    }
  } catch (e) {
    console.warn('[CommunityChatStorage] Failed to sync server deleted IDs:', e);
  }
};

/**
 * Records a message ID as deleted so it is not re-added from local caches.
 */
export const markLocalMessageDeleted = (id: string): void => {
  if (typeof window === 'undefined' || !id) return;
  try {
    const deletedIds = getLocalDeletedMessageIds();
    deletedIds.add(id);
    localStorage.setItem(DELETED_MSG_KEY, JSON.stringify(Array.from(deletedIds).slice(-2000)));

    // Also remove from saved messages
    const current = loadLocalChatMessages().filter(m => m.id !== id);
    writeRawChatStorage(current);
  } catch (e) {
    console.warn('[CommunityChatStorage] Failed to mark message deleted:', e);
  }
};

/**
 * Merge existing messages with incoming messages, resolving conflicts and maintaining reaction state.
 */
export const mergeChatMessages = (
  currentList: CommunityChatMessage[],
  incomingList: CommunityChatMessage[]
): CommunityChatMessage[] => {
  const deletedIds = getLocalDeletedMessageIds();
  const lastClearedAt = getLocalChatLastClearedAt();
  const map = new Map<string, CommunityChatMessage>();

  // Add existing
  for (const item of currentList || []) {
    if (!item || !item.id || deletedIds.has(item.id)) continue;
    const msgTime = new Date(item.timestamp).getTime();
    if (
      lastClearedAt > 0 &&
      !item.isPinned &&
      item.id !== 'announcement-welcome-system' &&
      !isNaN(msgTime) &&
      msgTime < lastClearedAt
    ) {
      continue;
    }
    map.set(item.id, item);
  }

  // Merge incoming (incoming takes precedence for updated reactions / pins / masks)
  for (const item of incomingList || []) {
    if (!item || !item.id || deletedIds.has(item.id)) continue;
    const msgTime = new Date(item.timestamp).getTime();
    if (
      lastClearedAt > 0 &&
      !item.isPinned &&
      item.id !== 'announcement-welcome-system' &&
      !isNaN(msgTime) &&
      msgTime < lastClearedAt
    ) {
      continue;
    }
    const existing = map.get(item.id);
    if (existing) {
      // Merge viewerDetails
      let mergedViewerDetails = existing.viewerDetails;
      if (item.viewerDetails && item.viewerDetails.length > 0) {
        const vdMap = new Map<string, any>();
        (existing.viewerDetails || []).forEach(v => {
          if (v) vdMap.set(v.userId || v.userName || v.userEmail || '', v);
        });
        item.viewerDetails.forEach(v => {
          if (v) {
            const k = v.userId || v.userName || v.userEmail || '';
            const ex = vdMap.get(k);
            vdMap.set(k, ex ? { ...ex, ...v } : v);
          }
        });
        mergedViewerDetails = Array.from(vdMap.values());
      }

      map.set(item.id, {
        ...existing,
        ...item,
        viewsCount: Math.max(item.viewsCount || 0, existing.viewsCount || 0) || 1,
        viewerDetails: mergedViewerDetails,
        reactions: item.reactions && Object.keys(item.reactions).length > 0
          ? item.reactions
          : (existing.reactions || {}),
        isPinned: typeof item.isPinned === 'boolean' ? item.isPinned : existing.isPinned
      });
    } else {
      map.set(item.id, {
        ...item,
        viewsCount: (item.viewsCount && item.viewsCount > 0) ? item.viewsCount : 1
      });
    }
  }

  // When authoritative messages arrive from server, if server has a pinned message, update pin state
  if (incomingList && incomingList.length > 0) {
    const incomingPinned = incomingList.find(m => m.isPinned);
    if (incomingPinned) {
      for (const [id, msg] of map.entries()) {
        const shouldBePinned = id === incomingPinned.id;
        if (msg.isPinned !== shouldBePinned) {
          map.set(id, { ...msg, isPinned: shouldBePinned });
        }
      }
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    const ta = new Date(a.timestamp).getTime() || 0;
    const tb = new Date(b.timestamp).getTime() || 0;
    return ta - tb;
  });
};
