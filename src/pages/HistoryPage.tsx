import { useState } from 'react';
import { ask } from '@tauri-apps/plugin-dialog';
import { useAppStore } from '../stores/useAppStore';
import { openFile, openFolder } from '../services/ytdlp';
import { cardClass, inputClass, linkBtnClass, mutedLinkBtnClass, PageHeader, Badge } from '../components/common';
import type { TaskKind } from '../types';

const kindLabel: Record<TaskKind, string> = { video: '视频', audio: '音频', subtitle: '字幕' };

export function HistoryPage() {
  const history = useAppStore((s) => s.history);
  const removeHistory = useAppStore((s) => s.removeHistory);
  const clearHistory = useAppStore((s) => s.clearHistory);
  const keepArchive = useAppStore((s) => s.settings.keepArchive);
  const [query, setQuery] = useState('');

  const q = query.trim().toLowerCase();
  const filtered = q
    ? history.filter((h) => h.title.toLowerCase().includes(q) || h.url.toLowerCase().includes(q))
    : history;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="下载历史" subtitle={keepArchive ? '查看和管理已下载的视频' : '「保留下载记录」已关闭，历史仅在本次运行期间保留'} />

      {/* 搜索 */}
      <div className="flex items-center justify-between">
        <div className="relative w-60">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="var(--color-text-tertiary)"
            strokeWidth="2"
            className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          >
            <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索标题或链接..."
            className={`${inputClass} pl-9 text-xs`}
          />
        </div>
        {history.length > 0 && (
          <button
            onClick={async () => {
              if (await ask('确定清除全部下载历史？已下载的文件不会被删除。', { title: '清除历史', kind: 'warning' })) clearHistory();
            }}
            className={`${linkBtnClass} h-8 text-[13px]`}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="3 6 5 6 21 6" />
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
            </svg>
            清除全部
          </button>
        )}
      </div>

      {/* 历史记录列表 */}
      {filtered.length > 0 ? (
        <div className={`${cardClass} p-0 overflow-hidden`}>
          {filtered.map((item, i) => {
            const file = item.files?.[0];
            return (
              <div
                key={item.id}
                className={`flex items-center gap-3 px-5 py-3 hover:bg-bg-secondary/60 transition-colors ${
                  i < filtered.length - 1 ? 'border-b border-divider' : ''
                }`}
              >
                <div className="w-2 h-2 rounded-full bg-success shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-medium text-text-primary truncate" title={item.url}>{item.title}</div>
                  <div className="flex items-center gap-2 mt-1 text-[11px] text-text-muted">
                    {[item.format, item.size, item.date].filter((t) => t && t !== '-').map((text, j) => (
                      <span key={j} className="flex items-center gap-2">
                        {j > 0 && <span className="w-[3px] h-[3px] rounded-full bg-text-muted" />}
                        {text}
                      </span>
                    ))}
                  </div>
                </div>
                {item.kind && <Badge tone="neutral">{kindLabel[item.kind]}</Badge>}
                {file && item.kind !== 'subtitle' && (
                  <button onClick={() => openFile(file).catch(() => {})} className={linkBtnClass}>打开</button>
                )}
                {(file || item.outputDir) && (
                  <button onClick={() => openFolder(file ?? item.outputDir!).catch(() => {})} className={linkBtnClass}>所在位置</button>
                )}
                <button onClick={() => removeHistory(item.id)} className={mutedLinkBtnClass}>删除</button>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="w-16 h-16 bg-divider rounded-2xl flex items-center justify-center mb-4">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--color-text-tertiary)" strokeWidth="1.5">
              <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
            </svg>
          </div>
          <h3 className="text-[15px] font-semibold text-text-primary mb-1">{q ? '没有匹配的记录' : '暂无记录'}</h3>
          <p className="text-[13px] text-text-secondary">{q ? '换个关键词试试' : '下载的视频会显示在这里'}</p>
        </div>
      )}
    </div>
  );
}
