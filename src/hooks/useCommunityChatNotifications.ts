import { useState, useEffect, useRef, useCallback } from 'react';
import { CommunityChatMessage, CommunityChatNotificationSettings, UserProfile } from '../types';
import { fetchWithRetry } from '../utils/fetchWithRetry';
import {
  getChatNotificationSettings,
  saveChatNotificationSettings,
  syncUserChatNotificationSettingsToServer,
  cacheAdminChatSettings,
  isMessageEligibleForAlert,
  handleIncomingChatMessageAlert,
  triggerSupportChatMessageAlert,
  handleServiceWorkerPushAlerted,
  installGlobalChatAudioUnlock,
  syncServerClockOffset,
  getLastSeenMessageId,
  setLastSeenMessageId,
  DEFAULT_CHAT_NOTIFICATION_SETTINGS
} from '../utils/communityChatNotifications';
import {
  fetchSupportMessagesFromServer,
  checkIsAdminUser,
  getWebUserId,
  loadUserSubscription
} from '../data/plansData';
import {
  resolveUniquePushUserId,
  verifyAndHealWebPushSubscription
} from '../utils/webPushManager';
import {
  syncServerDeletedMessageIds,
  syncServerChatClearedAt,
  getLocalDeletedMessageIds,
  loadLocalChatMessages,
  mergeChatMessages,
  saveLocalChatMessages,
  hydrateChatMessagesFromIndexedDB
} from '../utils/communityChatStorage';

export const useCommunityChatNotifications = (
  userProfile?: UserProfile,
  isChatTabActive: boolean = false,
  onNavigateToChat?: () => void
) => {
  const [settings, setSettings] = useState<CommunityChatNotificationSettings>(DEFAULT_CHAT_NOTIFICATION_SETTINGS);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState<boolean>(false);
  const isInitialLoadRef = useRef<boolean>(true);
  const knownMessageIdsRef = useRef<Set<string>>(new Set<string>());
  const isInitialSupportLoadRef = useRef<boolean>(true);
  const knownSupportMessageIdsRef = useRef<Set<string>>(new Set<string>());

  // Keep navigation callback in a ref to avoid recreating poll callback and timers
  const onNavigateRef = useRef(onNavigateToChat);
  useEffect(() => {
    onNavigateRef.current = onNavigateToChat;
  }, [onNavigateToChat]);

  // Hydrate from IndexedDB backup and install global audio unlock on mount
  useEffect(() => {
    installGlobalChatAudioUnlock();
    hydrateChatMessagesFromIndexedDB().catch(() => {});
  }, []);

  // Re-verify & auto-heal Web Push subscription whenever user profile/email changes (only if permission already granted)
  useEffect(() => {
    verifyAndHealWebPushSubscription(userProfile).catch(() => {});
  }, [userProfile?.email, userProfile?.id, userProfile?.name]);

  // Sync settings from local storage and push to server so Web Push / multi-user delivery respects user settings
  useEffect(() => {
    const initialSettings = getChatNotificationSettings();
    setSettings(initialSettings);
    const localStableId = localStorage.getItem('diaba_chat_stable_uid') || undefined;
    syncUserChatNotificationSettingsToServer(initialSettings, {
      id: userProfile?.id || localStableId,
      email: userProfile?.email,
      name: userProfile?.name
    });

    const handleSettingsChange = (e: any) => {
      if (e.detail) {
        setSettings(e.detail);
      }
    };

    window.addEventListener('diaba:chat-notification-settings-changed', handleSettingsChange);
    return () => {
      window.removeEventListener('diaba:chat-notification-settings-changed', handleSettingsChange);
    };
  }, [userProfile?.id, userProfile?.email, userProfile?.name]);

  // When user is on chat tab, clear unread count
  useEffect(() => {
    if (isChatTabActive) {
      setUnreadCount(0);
    }
  }, [isChatTabActive]);

  // Background polling for new messages (checks every 4 seconds for all users and admins)
  const pollForNewMessages = useCallback(async () => {
    // 1. Poll Support Chat messages for Admin (incoming user messages) and User (incoming admin replies)
    try {
      const supportMsgs = await fetchSupportMessagesFromServer();
      if (Array.isArray(supportMsgs)) {
        if (isInitialSupportLoadRef.current) {
          isInitialSupportLoadRef.current = false;
          supportMsgs.forEach((sm) => {
            if (sm && sm.id) knownSupportMessageIdsRef.current.add(sm.id);
          });
        } else {
          const sub = loadUserSubscription();
          const isCurrentClientAdmin =
            checkIsAdminUser(userProfile, sub?.username) ||
            (typeof window !== 'undefined' && localStorage.getItem('diabaai_admin_authed') === 'true');

          const mySupportIds = new Set<string>();
          if (userProfile?.email) mySupportIds.add(userProfile.email.trim().toLowerCase());
          if (userProfile?.id && userProfile.id !== 'user-1') mySupportIds.add(userProfile.id.trim().toLowerCase());
          if (sub?.userId) mySupportIds.add(String(sub.userId).trim().toLowerCase());
          if ((sub as any)?.userEmail) mySupportIds.add(String((sub as any).userEmail).trim().toLowerCase());
          try {
            const webUid = getWebUserId();
            if (webUid) mySupportIds.add(webUid.trim().toLowerCase());
            const guestSupportId = localStorage.getItem('diaba_support_user_id');
            if (guestSupportId) mySupportIds.add(guestSupportId.trim().toLowerCase());
            const pushUid = resolveUniquePushUserId(userProfile);
            if (pushUid) mySupportIds.add(pushUid.trim().toLowerCase());
          } catch {}

          const isSupportModalOpen = typeof document !== 'undefined' && !!document.getElementById('support-chat-modal');
          const isAdminSupportViewOpen = typeof document !== 'undefined' && !!document.getElementById('admin-support-chat-view');

          for (const sm of supportMsgs) {
            if (!sm || !sm.id || knownSupportMessageIdsRef.current.has(sm.id)) continue;
            knownSupportMessageIdsRef.current.add(sm.id);

            if (sm.id.startsWith('sup-intro-')) continue;

            if (sm.sender === 'user' && isCurrentClientAdmin) {
              triggerSupportChatMessageAlert(sm, 'to_admin', isAdminSupportViewOpen, { isLiveNewMessage: true });
            } else if (sm.sender === 'admin') {
              const isBroadcast = Boolean(sm.isBroadcast || sm.userId === '__ALL_USERS__');
              const targetCandidates = [
                sm.userId,
                sm.userEmail,
                sm.webUserId,
                sm.pushUserId
              ]
                .filter(Boolean)
                .map((v) => String(v).trim().toLowerCase());

              const isForMe = isBroadcast || targetCandidates.some((c) => mySupportIds.has(c));
              if (isForMe) {
                triggerSupportChatMessageAlert(sm, 'to_user', isSupportModalOpen, { isLiveNewMessage: true });
              }
            }
          }
        }
      }
    } catch {}

    // 2. Poll Community Chat messages
    try {
      const headers: Record<string, string> = {};
      const params = new URLSearchParams();
      if (userProfile?.email) {
        headers['x-user-email'] = userProfile.email;
        params.set('userEmail', userProfile.email);
      }
      const localStableUid = localStorage.getItem('diaba_chat_stable_uid') || '';
      const qUserId = userProfile?.id && userProfile.id !== 'user-1' ? userProfile.id : localStableUid;
      if (qUserId) {
        params.set('userId', qUserId);
      }
      const queryStr = params.toString();
      const res = await fetchWithRetry(`/api/community-chat/messages${queryStr ? `?${queryStr}` : ''}`, { headers });
      if (!res || !res.ok) return;
      const data = await res.json();
      if (!data.success || !Array.isArray(data.messages)) return;

      if (typeof data.serverNow === 'number') {
        syncServerClockOffset(data.serverNow);
      }

      if (data.settings) {
        cacheAdminChatSettings(data.settings);
        if (data.settings.lastClearedAt) {
          syncServerChatClearedAt(data.settings.lastClearedAt);
        }
      }

      // Sync server-deleted IDs so deleted messages can never alert or resurrect
      if (Array.isArray(data.deletedIds) && data.deletedIds.length > 0) {
        syncServerDeletedMessageIds(data.deletedIds);
        data.deletedIds.forEach((id: string) => {
          if (id) knownMessageIdsRef.current.add(id);
        });
      }

      const deletedSet = getLocalDeletedMessageIds();
      const incomingMsgs: CommunityChatMessage[] = data.messages.filter(
        (m: CommunityChatMessage) => m && m.id && !deletedSet.has(m.id)
      );

      // Merge with locally preserved messages so app updates / container restarts never wipe history
      const localCached = loadLocalChatMessages();
      const mergedMsgs = mergeChatMessages(localCached, incomingMsgs);
      saveLocalChatMessages(mergedMsgs);

      // If client archive has valid messages missing on the server (e.g. after an app update),
      // restore them to the server archive so all users retain the full conversation
      const serverIds = new Set(incomingMsgs.map(m => m.id));
      const missingOnServer = mergedMsgs.filter(
        m => m && m.id && !serverIds.has(m.id) && !deletedSet.has(m.id)
      );
      if (missingOnServer.length > 0) {
        fetch('/api/community-chat/sync-archive', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ clientMessages: missingOnServer })
        }).catch(() => {});
      }

      window.dispatchEvent(
        new CustomEvent('diaba:community-chat-messages-synced', {
          detail: {
            messages: mergedMsgs,
            settings: data.settings,
            deletedIds: data.deletedIds
          }
        })
      );

      const localStableId = localStorage.getItem('diaba_chat_stable_uid') || undefined;
      const effectiveUserId = userProfile?.id && userProfile.id !== 'user-1' ? userProfile.id : (localStableId || userProfile?.id);
      const currentSettings = getChatNotificationSettings();

      // On initial app mount, initialize the known IDs set without blasting sound alerts for historical messages
      if (isInitialLoadRef.current) {
        isInitialLoadRef.current = false;
        mergedMsgs.forEach((m) => knownMessageIdsRef.current.add(m.id));
        const lastSeen = getLastSeenMessageId();
        if (lastSeen) {
          const lastIdx = mergedMsgs.findIndex((m) => m.id === lastSeen);
          if (lastIdx !== -1 && lastIdx < mergedMsgs.length - 1) {
            const unseen = mergedMsgs.slice(lastIdx + 1).filter((m) =>
              isMessageEligibleForAlert(
                m,
                currentSettings,
                effectiveUserId,
                userProfile?.email,
                userProfile?.name,
                data.settings
              )
            );
            setUnreadCount(unseen.length);
          }
        }
        return;
      }

      // Check for genuinely new incoming messages
      let newCount = 0;
      for (const msg of incomingMsgs) {
        if (!knownMessageIdsRef.current.has(msg.id)) {
          knownMessageIdsRef.current.add(msg.id);

          const isEligible = isMessageEligibleForAlert(
            msg,
            currentSettings,
            effectiveUserId,
            userProfile?.email,
            userProfile?.name,
            data.settings
          );

          // Trigger mobile/sound/push/toast alert based on user & admin settings
          handleIncomingChatMessageAlert(
            msg,
            effectiveUserId,
            userProfile?.email,
            isChatTabActive,
            onNavigateRef.current,
            userProfile?.name,
            data.settings,
            { serverNow: data.serverNow, isLiveNewMessage: true }
          );

          if (!isChatTabActive && isEligible) {
            newCount += 1;
          }
        }
      }

      if (newCount > 0 && !isChatTabActive) {
        setUnreadCount((prev) => prev + newCount);
      }

      if (incomingMsgs.length > 0) {
        const newest = incomingMsgs[incomingMsgs.length - 1];
        if (isChatTabActive && newest?.id) {
          setLastSeenMessageId(newest.id);
        }
      }
    } catch (e) {
      // Quiet background failure
    }
  }, [userProfile?.id, userProfile?.email, userProfile?.name, isChatTabActive]);

  useEffect(() => {
    // Initial fetch
    pollForNewMessages();

    // Background interval
    const interval = setInterval(() => {
      pollForNewMessages();
    }, 4000);

    // Immediately sync & verify push subscription when waking phone or returning to browser tab
    const handleWakeOrFocus = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        pollForNewMessages();
        verifyAndHealWebPushSubscription(userProfile).catch(() => {});
      }
    };
    window.addEventListener('focus', handleWakeOrFocus);
    document.addEventListener('visibilitychange', handleWakeOrFocus);

    let bc: BroadcastChannel | null = null;
    const handlePushAlerted = (payload: any) => {
      const messageId = payload?.messageId;
      if (messageId) {
        knownMessageIdsRef.current.add(messageId);
        knownSupportMessageIdsRef.current.add(messageId);
        const isSupportModalOpen = typeof document !== 'undefined' && !!document.getElementById('support-chat-modal');
        const isAdminSupportViewOpen = typeof document !== 'undefined' && !!document.getElementById('admin-support-chat-view');
        handleServiceWorkerPushAlerted(payload, {
          isChatTabActive,
          isSupportModalOpen,
          isAdminSupportViewOpen
        });
      }
    };

    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('diaba_chat_navigation');
        bc.onmessage = (ev) => {
          if (ev.data?.type === 'PUSH_MESSAGE_ALERTED' && ev.data?.messageId) {
            handlePushAlerted(ev.data);
          }
        };
      }
    } catch {}

    const handleSwMessage = (ev: MessageEvent) => {
      if (ev.data?.type === 'PUSH_MESSAGE_ALERTED' && ev.data?.messageId) {
        handlePushAlerted(ev.data);
      }
    };
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleSwMessage);
    }

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleWakeOrFocus);
      document.removeEventListener('visibilitychange', handleWakeOrFocus);
      if (bc) bc.close();
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', handleSwMessage);
      }
    };
  }, [pollForNewMessages]);

  const toggleMasterNotifications = () => {
    const localStableId = localStorage.getItem('diaba_chat_stable_uid') || undefined;
    const updated = {
      ...settings,
      enabled: !settings.enabled
    };
    setSettings(updated);
    saveChatNotificationSettings(updated, {
      id: userProfile?.id || localStableId,
      email: userProfile?.email,
      name: userProfile?.name
    });
  };

  return {
    notificationSettings: settings,
    unreadCount,
    isSettingsModalOpen,
    openNotificationSettings: () => setIsSettingsModalOpen(true),
    closeNotificationSettings: () => setIsSettingsModalOpen(false),
    toggleMasterNotifications
  };
};
