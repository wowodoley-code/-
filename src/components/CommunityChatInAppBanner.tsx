import React, { useState, useEffect, useRef } from 'react';
import { MessageSquare, X, ArrowRight, ShieldCheck } from 'lucide-react';
import { CommunityChatMessage } from '../types';
import { useTheme } from '../context/ThemeContext';

interface CommunityChatInAppBannerProps {
  onOpenChat: () => void;
  isChatTabActive: boolean;
  theme?: 'dark' | 'light';
  language?: 'ru' | 'en';
}

export const CommunityChatInAppBanner: React.FC<CommunityChatInAppBannerProps> = ({
  onOpenChat,
  isChatTabActive,
  theme,
  language = 'ru'
}) => {
  const { theme: contextTheme } = useTheme();
  const [activeAlert, setActiveAlert] = useState<CommunityChatMessage | null>(null);
  const [supportMeta, setSupportMeta] = useState<{
    supportChat?: boolean;
    supportDirection?: 'to_admin' | 'to_user';
    supportUserId?: string;
  } | null>(null);
  const currentTheme = theme || contextTheme || 'dark';
  const isLight = currentTheme === 'light';
  const isRu = language === 'ru';

  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const handleInAppAlert = (e: any) => {
      const detail = e.detail;
      if (!detail || !detail.message) return;
      // If user is already on the community chat tab, skip community chat banner (but still show support chat alerts)
      if (isChatTabActive && !detail.supportChat) return;

      setActiveAlert(detail.message);
      if (detail.supportChat) {
        setSupportMeta({
          supportChat: true,
          supportDirection: detail.supportDirection,
          supportUserId: detail.supportUserId
        });
      } else {
        setSupportMeta(null);
      }

      if (dismissTimerRef.current) {
        clearTimeout(dismissTimerRef.current);
      }
      // Auto-dismiss after 6.5 seconds
      dismissTimerRef.current = setTimeout(() => {
        setActiveAlert((curr) => (curr?.id === detail.message.id ? null : curr));
        dismissTimerRef.current = null;
      }, 6500);
    };

    window.addEventListener('diaba:chat-inapp-alert', handleInAppAlert);
    return () => {
      window.removeEventListener('diaba:chat-inapp-alert', handleInAppAlert);
      if (dismissTimerRef.current) {
        clearTimeout(dismissTimerRef.current);
        dismissTimerRef.current = null;
      }
    };
  }, [isChatTabActive]);

  if (!activeAlert || (isChatTabActive && !supportMeta?.supportChat)) return null;

  return (
    <div className="fixed top-4 left-1/2 transform -translate-x-1/2 z-50 w-full max-w-md px-4 animate-in slide-in-from-top-4 duration-300 pointer-events-auto">
      <div
        className={`rounded-2xl p-3.5 shadow-2xl border flex items-center gap-3 backdrop-blur-md transition-all ${
          isLight
            ? 'bg-white/95 text-slate-900 border-slate-200 shadow-xl shadow-slate-900/10'
            : 'bg-slate-900/95 text-slate-100 border-emerald-500/40 shadow-emerald-950/40'
        }`}
      >
        {/* Avatar / Icon */}
        <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-emerald-500 to-teal-500 flex items-center justify-center text-white shrink-0 shadow">
          <MessageSquare className="w-5 h-5" />
        </div>

        {/* Message preview */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <span className={`font-bold text-xs truncate max-w-[140px] ${isLight ? 'text-teal-700' : 'text-emerald-300'}`}>
              {activeAlert.userName || (isRu ? 'Участник' : 'Member')}
            </span>
            {activeAlert.userRole === 'admin' && (
              <span className={`px-1.5 py-0.5 text-[10px] font-bold rounded flex items-center gap-0.5 shadow-xs ${
                isLight ? 'bg-amber-500 text-slate-950 border border-amber-600/30' : 'bg-emerald-500/30 text-emerald-300'
              }`}>
                <ShieldCheck className="w-3 h-3" />
                <span>Admin</span>
              </span>
            )}
            <span className={`text-[10px] ml-auto shrink-0 ${isLight ? 'text-slate-400' : 'text-slate-400'}`}>
              {supportMeta?.supportChat
                ? (isRu ? 'в чате поддержки' : 'in support chat')
                : (isRu ? 'в чате' : 'in chat')}
            </span>
          </div>

          <div className={`text-xs truncate mt-0.5 ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>
            {activeAlert.text}
          </div>
        </div>

        {/* Action Button */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              const currentMeta = supportMeta;
              setActiveAlert(null);
              setSupportMeta(null);
              if (currentMeta?.supportChat) {
                if (currentMeta.supportDirection === 'to_admin') {
                  window.dispatchEvent(new CustomEvent('diaba:navigate-tab', { detail: 'admin' }));
                  setTimeout(() => {
                    window.dispatchEvent(
                      new CustomEvent('diaba:admin-open-support-chat', {
                        detail: { userId: currentMeta.supportUserId }
                      })
                    );
                  }, 120);
                } else {
                  window.dispatchEvent(new CustomEvent('diaba:open-support-chat'));
                }
              } else {
                onOpenChat();
              }
            }}
            className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1 shadow-md transition-all active:scale-95"
          >
            <span>{isRu ? 'В чат' : 'Open'}</span>
            <ArrowRight className="w-3 h-3" />
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveAlert(null);
              setSupportMeta(null);
            }}
            className={`p-1 rounded-lg transition-colors ${
              isLight ? 'text-slate-400 hover:text-slate-700 hover:bg-slate-100' : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
