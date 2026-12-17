import { useState } from 'react';
import { useAppStore } from '../stores/useAppStore';
import { openPrivacySettings } from '../services/ytdlp';
import { translateError, type FriendlyError } from '../lib/errors';
import { Notice } from './common';

export const isCookieAccessError = (error: string) => translateError(error).action === 'cookie-access';

/** Copies the raw (sanitized, untranslated) error so users can report it; the raw text is never displayed */
function CopyButton({ raw }: { raw: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        navigator.clipboard.writeText(raw).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }).catch(() => {});
      }}
      className="bg-transparent border-0 p-0 text-[11px] font-medium text-text-muted hover:text-text-secondary hover:underline cursor-pointer shrink-0"
    >
      {copied ? '已复制' : '复制错误信息'}
    </button>
  );
}

function Actions({ error }: { error: FriendlyError }) {
  const cookieEnabled = useAppStore((s) => s.settings.cookieEnabled);
  const setSettings = useAppStore((s) => s.setSettings);
  const setCurrentPage = useAppStore((s) => s.setCurrentPage);
  return (
    <div className="flex items-center gap-3.5 mt-1.5">
      {error.action === 'cookie-access' && (
        <button
          onClick={() => openPrivacySettings().catch(() => {})}
          className="bg-transparent border-0 p-0 text-xs font-medium text-accent hover:text-accent-hover hover:underline cursor-pointer shrink-0"
        >
          打开系统设置 →
        </button>
      )}
      {error.action === 'enable-cookie' && !cookieEnabled && (
        <button
          onClick={() => { setSettings({ cookieEnabled: true }); setCurrentPage('download'); }}
          className="bg-transparent border-0 p-0 text-xs font-medium text-accent hover:text-accent-hover hover:underline cursor-pointer shrink-0"
        >
          启用 Cookie →
        </button>
      )}
      <CopyButton raw={error.raw} />
    </div>
  );
}

/** Full error block: Chinese title, how to fix, and follow-up actions */
export function ErrorNotice({ error, fallbackTitle }: { error: string; fallbackTitle?: string }) {
  const friendly = translateError(error, fallbackTitle);
  return (
    <Notice tone="error">
      <div className="font-semibold">{friendly.title}</div>
      {friendly.hint && <div className="text-text-secondary mt-0.5">{friendly.hint}</div>}
      <Actions error={friendly} />
    </Notice>
  );
}

/** Compact one-line error for list rows */
export function ErrorInline({ error, fallbackTitle }: { error: string; fallbackTitle?: string }) {
  const friendly = translateError(error, fallbackTitle);
  return (
    <div className="text-[11px] mt-[3px] leading-normal">
      <span className="text-error">{friendly.title}</span>
      {friendly.hint && <span className="text-text-muted">　{friendly.hint}</span>}
      <span className="ml-2"><CopyButton raw={friendly.raw} /></span>
    </div>
  );
}
