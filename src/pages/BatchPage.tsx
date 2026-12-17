import { open } from '@tauri-apps/plugin-dialog';
import { readTextFile } from '@tauri-apps/plugin-fs';
import { useAppStore } from '../stores/useAppStore';
import { parseBatch, runBatch, stopBatch } from '../services/batch';
import { audioTargetLabel, PRESET_LABELS } from '../lib/formats';
import { extractUrl } from '../lib/url';
import { ErrorInline, ErrorNotice, isCookieAccessError } from '../components/ErrorNotice';
import {
  cardClass, cardTitleClass, inputClass, labelClass, selectClass, secondaryBtnClass,
  primaryBtnClass, PageHeader, Notice, Badge, SwitchRow, ProgressLine, Spinner, type BadgeTone,
} from '../components/common';
import type { BatchItemStatus, FormatPreset } from '../types';

const statusMap: Record<BatchItemStatus, { dot: string; label: string; tone: BadgeTone }> = {
  parsing: { dot: 'bg-accent', label: '解析中', tone: 'accent' },
  ready: { dot: 'bg-success', label: '就绪', tone: 'success' },
  queued: { dot: 'bg-text-secondary', label: '排队中', tone: 'neutral' },
  downloading: { dot: 'bg-accent', label: '下载中', tone: 'accent' },
  done: { dot: 'bg-success', label: '完成', tone: 'success' },
  error: { dot: 'bg-error', label: '失败', tone: 'error' },
  skipped: { dot: 'bg-text-secondary', label: '已跳过', tone: 'neutral' },
  cancelled: { dot: 'bg-text-secondary', label: '已取消', tone: 'neutral' },
};

export function BatchPage() {
  const settings = useAppStore((s) => s.settings);
  const urls = useAppStore((s) => s.batchUrls);
  const setUrls = useAppStore((s) => s.setBatchUrls);
  const batchItems = useAppStore((s) => s.batchItems);
  const setBatchItems = useAppStore((s) => s.setBatchItems);
  const isParsing = useAppStore((s) => s.batchParsing);
  const importError = useAppStore((s) => s.batchImportError);
  const setImportError = useAppStore((s) => s.setBatchImportError);
  const batchRunning = useAppStore((s) => s.batchRunning);
  const options = useAppStore((s) => s.batchOptions);
  const setOptions = useAppStore((s) => s.setBatchOptions);
  const tasks = useAppStore((s) => s.tasks);

  const handleParse = async () => {
    const urlList = urls.split('\n').map(extractUrl).filter((u) => u.length > 0);
    if (urlList.length === 0) return;
    await parseBatch(urlList);
  };

  const handleImportFile = async () => {
    setImportError(null);
    try {
      const file = await open({ filters: [{ name: '文本文件', extensions: ['txt'] }], title: '导入链接文件' });
      if (typeof file === 'string') {
        const content = await readTextFile(file);
        const currentUrls = useAppStore.getState().batchUrls;
        setUrls(currentUrls.trim() ? `${currentUrls.trim()}\n${content.trim()}` : content.trim());
      }
    } catch (error) {
      setImportError(String(error));
    }
  };

  const handleClear = () => {
    setUrls('');
    setBatchItems([]);
    setImportError(null);
  };

  const count = (...statuses: BatchItemStatus[]) => batchItems.filter((i) => statuses.includes(i.status)).length;
  const readyCount = count('ready', 'cancelled');
  const doneCount = count('done');
  const errorCount = count('error');
  const busy = isParsing || batchRunning;
  // 读取 Cookie 的权限问题会让所有链接失败，单独在顶部提示一次
  const cookieAccessError = batchItems.find((i) => i.error && isCookieAccessError(i.error))?.error;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="批量下载" subtitle="同时下载多个视频，播放列表链接会自动展开">
        <Notice>💡 如遇无法解析的情况，请在「下载」页启用 Cookie</Notice>
        {importError && <ErrorNotice error={importError} fallbackTitle="导入文件失败" />}
        {cookieAccessError && <ErrorNotice error={cookieAccessError} />}
      </PageHeader>

      {/* 输入链接 */}
      <div className={cardClass}>
        <div className="flex items-center justify-between mb-3">
          <h3 className={cardTitleClass}>输入链接</h3>
          {batchItems.length > 0 && (
            <Badge tone="accent">
              {batchItems.length} 个视频{doneCount > 0 ? ` · ${doneCount} 完成` : ''}{errorCount > 0 ? ` · ${errorCount} 失败` : ''}
            </Badge>
          )}
        </div>
        <textarea
          value={urls}
          onChange={(e) => setUrls(e.target.value)}
          placeholder="每行输入一个视频或播放列表链接..."
          disabled={busy}
          className={`${inputClass} h-auto min-h-[120px] py-2.5 px-3 resize-y font-[inherit]`}
        />
        <div className="flex items-center justify-between mt-3">
          <p className="text-[11px] text-text-muted">支持 YouTube、Bilibili、Twitter 等 1000+ 网站</p>
          <button onClick={handleParse} disabled={busy || !urls.trim()} className={primaryBtnClass('md')}>
            {isParsing && <Spinner size={14} />}
            {isParsing ? '解析中...' : '解析链接'}
          </button>
        </div>

        {batchItems.length > 0 && (
          <div className="mt-4 flex flex-col gap-1.5 max-h-[360px] overflow-y-auto">
            {batchItems.map((item) => {
              const s = statusMap[item.status];
              const task = item.taskId ? tasks.find((t) => t.id === item.taskId) : undefined;
              const percent = item.status === 'downloading' ? task?.progress?.percent ?? null : null;
              return (
                <div key={item.id} className="px-3 py-2.5 bg-bg-secondary hover:bg-bg-tertiary/70 rounded-lg transition-colors">
                  <div className="flex items-center gap-2.5">
                    <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${s.dot}`} />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs text-text-primary truncate">{item.title || item.url}</div>
                      {item.title && <div className="text-[11px] text-text-muted mt-0.5 font-mono truncate">{item.url}</div>}
                      {item.error && <ErrorInline error={item.error} fallbackTitle={item.taskId ? '下载失败' : '解析失败'} />}
                    </div>
                    {percent != null && <span className="text-[11px] text-text-secondary tabular-nums">{percent.toFixed(0)}%</span>}
                    {item.status === 'downloading' && task?.status === 'processing' && <span className="text-[11px] text-warning">处理中</span>}
                    <Badge tone={s.tone}>{s.label}</Badge>
                    {item.status !== 'parsing' && item.status !== 'downloading' && !batchRunning && (
                      <button
                        onClick={() => setBatchItems((prev) => prev.filter((i) => i.id !== item.id))}
                        title="移除"
                        className="w-5 h-5 border-0 bg-transparent hover:bg-border-light rounded text-text-muted hover:text-text-secondary cursor-pointer flex items-center justify-center shrink-0 p-0"
                      >
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                        </svg>
                      </button>
                    )}
                  </div>
                  {item.status === 'downloading' && (
                    <div className="mt-2">
                      <ProgressLine percent={task?.status === 'processing' ? 100 : percent} tone={task?.status === 'processing' ? 'warning' : 'accent'} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 批量设置 */}
      <div className={cardClass}>
        <h3 className={cardTitleClass}>批量设置</h3>
        <div className="mt-4 grid grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>统一格式</label>
            <select
              value={options.preset}
              disabled={batchRunning}
              onChange={(e) => setOptions({ preset: e.target.value as FormatPreset })}
              className={selectClass}
            >
              {(Object.keys(PRESET_LABELS) as FormatPreset[]).map((p) => (
                <option key={p} value={p}>
                  {p === 'audio' ? `仅音频 · ${audioTargetLabel(settings.defaultAudioFormat)}` : PRESET_LABELS[p]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>并发下载数</label>
            <select
              value={options.concurrency}
              disabled={batchRunning}
              onChange={(e) => setOptions({ concurrency: parseInt(e.target.value, 10) })}
              className={selectClass}
            >
              {[1, 2, 3, 5].map((n) => <option key={n} value={n}>{n} 个</option>)}
            </select>
          </div>
        </div>
        <div className="mt-1.5">
          <SwitchRow
            label="跳过已下载"
            desc="自动跳过下载历史中已存在的视频"
            checked={options.skipDownloaded}
            disabled={batchRunning}
            onChange={(on) => setOptions({ skipDownloaded: on })}
          />
          <SwitchRow
            label="出错时继续"
            desc="关闭后，任一视频下载失败即停止后续任务"
            checked={options.continueOnError}
            disabled={batchRunning}
            last
            onChange={(on) => setOptions({ continueOnError: on })}
          />
        </div>
      </div>

      {/* Actions */}
      <div className="flex gap-3">
        {batchRunning ? (
          <button
            onClick={stopBatch}
            className="h-11 px-5 rounded-[10px] text-[15px] font-semibold border-0 cursor-pointer flex-1 inline-flex items-center justify-center gap-2 bg-error hover:bg-error-hover text-white"
          >
            <Spinner />
            停止批量下载
          </button>
        ) : (
          <button
            onClick={runBatch}
            disabled={isParsing || readyCount === 0}
            className={primaryBtnClass('lg', 'flex-1 shadow-[0_2px_8px_rgba(0,113,227,0.3)]')}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3" /></svg>
            开始批量下载{readyCount > 0 ? `（${readyCount} 个）` : ''}
          </button>
        )}
        <button onClick={handleImportFile} disabled={busy} className={`${secondaryBtnClass} h-11 px-5 rounded-[10px] text-sm`}>
          导入文件
        </button>
        <button
          onClick={handleClear}
          disabled={busy}
          className="h-11 px-4 bg-transparent hover:bg-accent-light text-accent disabled:text-text-muted disabled:hover:bg-transparent disabled:cursor-not-allowed border-0 rounded-[10px] text-sm font-medium cursor-pointer shrink-0"
        >
          清空
        </button>
      </div>
    </div>
  );
}
