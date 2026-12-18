import React from 'react';
import { fetchWithRetry } from './fetchWithRetry';

export const CHAT_CLICKABLE_LINKS_STORAGE_KEY = 'diaba_chat_clickable_links_enabled_v1';
export const CHAT_LINKS_POLICY_EVENT = 'diaba:chat-links-policy-changed';

export function loadChatClickableLinksEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = localStorage.getItem(CHAT_CLICKABLE_LINKS_STORAGE_KEY);
    if (raw !== null) {
      return raw === 'true';
    }
  } catch {
    // safe fallback
  }
  return true;
}

export function syncChatClickableLinksFromServer(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  const normalized = Boolean(enabled);
  try {
    const prev = localStorage.getItem(CHAT_CLICKABLE_LINKS_STORAGE_KEY);
    const nextStr = String(normalized);
    if (prev !== nextStr) {
      localStorage.setItem(CHAT_CLICKABLE_LINKS_STORAGE_KEY, nextStr);
    }
    window.dispatchEvent(
      new CustomEvent(CHAT_LINKS_POLICY_EVENT, {
        detail: { enabled: normalized }
      })
    );
  } catch {
    // ignore storage errors
  }
}

export async function fetchChatClickableLinksPolicy(): Promise<boolean> {
  try {
    const res = await fetchWithRetry('/api/chat-links-policy');
    if (!res || !res.ok) return loadChatClickableLinksEnabled();
    const data = await res.json();
    if (data?.success && typeof data.clickableLinksEnabled === 'boolean') {
      syncChatClickableLinksFromServer(data.clickableLinksEnabled);
      return data.clickableLinksEnabled;
    }
  } catch {
    // keep cached value on network error
  }
  return loadChatClickableLinksEnabled();
}

export async function updateChatClickableLinksPolicy(
  enabled: boolean,
  adminEmail: string,
  username?: string
): Promise<{ success: boolean; clickableLinksEnabled: boolean; error?: string }> {
  try {
    const res = await fetch('/api/chat-links-policy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clickableLinksEnabled: Boolean(enabled),
        adminEmail: (adminEmail || '').trim(),
        username: (username || '').trim()
      })
    });
    const data = await res.json();
    if (res.ok && data?.success && typeof data.clickableLinksEnabled === 'boolean') {
      syncChatClickableLinksFromServer(data.clickableLinksEnabled);
      return {
        success: true,
        clickableLinksEnabled: data.clickableLinksEnabled
      };
    }
    return {
      success: false,
      clickableLinksEnabled: loadChatClickableLinksEnabled(),
      error: data?.message || data?.error || 'Недостаточно прав для изменения настройки'
    };
  } catch (err: any) {
    return {
      success: false,
      clickableLinksEnabled: loadChatClickableLinksEnabled(),
      error: err?.message || 'Ошибка сети при сохранении настройки'
    };
  }
}

export function buildChatMessagePermalink(messageId: string): string {
  if (typeof window === 'undefined') return `#chat-msg-${messageId}`;
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('tab', 'community_chat');
    url.searchParams.set('msg', messageId);
    url.hash = `chat-msg-${messageId}`;
    return url.toString();
  } catch {
    return `#chat-msg-${messageId}`;
  }
}

// Match explicit http(s) URLs, www. domains, recognized bare domain URLs (excluding emails/decimals/abbreviations),
// and direct in-chat message anchor links (#chat-msg-...).
const CHAT_LINK_REGEX =
  /(https?:\/\/[^\s<>"'`]+|(?<![@\w/.-])www\.[^\s<>"'`]+|(?<![@\w/.-])(?:[a-zA-Z0-9\u0400-\u04FF](?:[a-zA-Z0-9\u0400-\u04FF-]{0,61}[a-zA-Z0-9\u0400-\u04FF])?\.)+(?:ru|рф|com|net|org|io|ai|me|app|dev|info|biz|pro|online|site|store|shop|club|tech|xyz|ua|by|kz|de|uk|fr|es|it|us|ca|eu|gov|edu|tv|cc|gg|ly|be|co|su|link|click|page|top|live|cloud|space|media|news|blog|health|med)(?::\d{2,5})?(?:[/?#][^\s<>"'`]*)?(?![a-zA-Z0-9\u0400-\u04FF_-])|(?<![\w/-])#chat-msg-[a-zA-Z0-9_-]+)/gi;

const TRAILING_PUNCTUATION = new Set(['.', ',', ';', ':', '!', '?', '»', '«', '"', "'"]);

function splitTrailingPunctuation(rawToken: string): { core: string; trailing: string } {
  let core = rawToken;
  let trailing = '';

  while (core.length > 0) {
    const lastChar = core[core.length - 1];
    if (TRAILING_PUNCTUATION.has(lastChar)) {
      trailing = lastChar + trailing;
      core = core.slice(0, -1);
      continue;
    }
    if (lastChar === ')') {
      const openCount = (core.match(/\(/g) || []).length;
      const closeCount = (core.match(/\)/g) || []).length;
      if (closeCount > openCount) {
        trailing = lastChar + trailing;
        core = core.slice(0, -1);
        continue;
      }
    }
    if (lastChar === ']') {
      const openCount = (core.match(/\[/g) || []).length;
      const closeCount = (core.match(/\]/g) || []).length;
      if (closeCount > openCount) {
        trailing = lastChar + trailing;
        core = core.slice(0, -1);
        continue;
      }
    }
    if (lastChar === '}') {
      const openCount = (core.match(/\{/g) || []).length;
      const closeCount = (core.match(/\}/g) || []).length;
      if (closeCount > openCount) {
        trailing = lastChar + trailing;
        core = core.slice(0, -1);
        continue;
      }
    }
    break;
  }

  return { core, trailing };
}

function resolveSafeHref(rawCore: string): {
  href: string | null;
  targetMessageId: string | null;
} {
  if (!rawCore) return { href: null, targetMessageId: null };

  // Direct in-chat message anchor (#chat-msg-...)
  if (rawCore.startsWith('#chat-msg-')) {
    const msgId = rawCore.slice('#chat-msg-'.length).trim();
    if (/^[a-zA-Z0-9_-]+$/.test(msgId)) {
      return { href: rawCore, targetMessageId: msgId };
    }
    return { href: null, targetMessageId: null };
  }

  const candidate = /^https?:\/\//i.test(rawCore) ? rawCore : `https://${rawCore}`;

  try {
    const parsed = new URL(candidate);
    // Strict allowlist: ONLY http: and https: protocols are ever permitted
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { href: null, targetMessageId: null };
    }
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return { href: null, targetMessageId: null };
    }

    // Detect same-origin link pointing directly to a specific chat message
    let targetMessageId: string | null = null;
    if (typeof window !== 'undefined' && parsed.origin === window.location.origin) {
      const hashMatch = parsed.hash.match(/^#chat-msg-([a-zA-Z0-9_-]+)$/);
      const queryMsg = parsed.searchParams.get('msg') || parsed.searchParams.get('chatMsg');
      if (hashMatch && hashMatch[1]) {
        targetMessageId = hashMatch[1];
      } else if (queryMsg && /^[a-zA-Z0-9_-]+$/.test(queryMsg)) {
        targetMessageId = queryMsg;
      }
    }

    return { href: parsed.toString(), targetMessageId };
  } catch {
    return { href: null, targetMessageId: null };
  }
}

export interface RenderChatLinksOptions {
  enabled: boolean;
  isLight?: boolean;
  isOnAccentBg?: boolean;
  onJumpToMessage?: (messageId: string) => void;
}

/**
 * Safely renders chat message text with clickable hyperlinks when enabled by administrator.
 * Returns untouched plain text when links are disabled.
 */
export function renderChatMessageWithLinks(
  text: string,
  options: RenderChatLinksOptions
): React.ReactNode {
  if (!text) return text;
  if (!options.enabled) return text;

  const { isLight = false, isOnAccentBg = false, onJumpToMessage } = options;

  const linkClassName = isOnAccentBg
    ? 'underline decoration-white/85 hover:decoration-white text-white font-semibold break-all transition-opacity hover:opacity-90 cursor-pointer'
    : isLight
    ? 'underline decoration-teal-600/75 hover:decoration-teal-800 text-teal-700 hover:text-teal-900 font-semibold break-all transition-colors cursor-pointer'
    : 'underline decoration-sky-400/75 hover:decoration-sky-300 text-sky-300 hover:text-sky-200 font-semibold break-all transition-colors cursor-pointer';

  const regex = new RegExp(CHAT_LINK_REGEX.source, 'gi');
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let linkIdx = 0;

  while ((match = regex.exec(text)) !== null) {
    const matchStart = match.index;
    const rawToken = match[0];

    if (matchStart > lastIndex) {
      nodes.push(text.slice(lastIndex, matchStart));
    }

    const { core, trailing } = splitTrailingPunctuation(rawToken);
    const { href, targetMessageId } = resolveSafeHref(core);

    if (href) {
      if (targetMessageId && onJumpToMessage) {
        const msgIdToJump = targetMessageId;
        nodes.push(
          <a
            key={`chat-link-${linkIdx++}`}
            href={href}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onJumpToMessage(msgIdToJump);
            }}
            className={linkClassName}
            title="Перейти к сообщению"
          >
            {core}
          </a>
        );
      } else {
        nodes.push(
          <a
            key={`chat-link-${linkIdx++}`}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className={linkClassName}
          >
            {core}
          </a>
        );
      }
      if (trailing) {
        nodes.push(trailing);
      }
    } else {
      nodes.push(rawToken);
    }

    lastIndex = matchStart + rawToken.length;
  }

  if (lastIndex === 0) {
    return text;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}
