import { useAppStore, isTaskActive } from '../stores/useAppStore';
import { openFile, openFolder } from '../services/ytdlp';
import { cancelTask } from '../services/downloads';
import { formatBytes, formatEta, formatSpeed } from '../lib/formats';
import {
  cardClass, cardTitleClass, linkBtnClass, dangerLinkBtnClass, mutedLinkBtnClass,
  Badge, ProgressLine, type BadgeTone,
} from './common';
import { ErrorInline } from './ErrorNotice';
import type { DownloadTask } from '../types';

const statusBadge: Record<DownloadTask['status'], { label: string; tone: BadgeTone }> = {
  starting: { label: '准备中', tone: 'accent' },
  downloading: { label: '下载中', tone: 'accent' },
  processing: { label: '处理中', tone: 'warning' },
  completed: { label: '完成', tone: 'success' },
  error: { label: '失败', tone: 'error' },
  cancelled: { label: '已取消', tone: 'neutral' },
};

function progressText(task: DownloadTask): string {
  const p = task.progress;
  if (task.status === 'processing') return '合并 / 转码中…';
  if (!p) return task.status === 'starting' ? '正在连接…' : '';
  const parts: string[] = [];
  if (p.percent != null) parts.push(`${p.percent.toFixed(1)}%`);
  if (p.totalBytes) parts.push(`${formatBytes(p.downloadedBytes)} / ${formatBytes(p.totalBytes)}`);
  else if (p.downloadedBytes) parts.push(formatBytes(p.downloadedBytes));
  const speed = formatSpeed(p.speed);
  if (speed) parts.push(speed);
  const eta = formatEta(p.eta);
  if (eta) parts.push(`剩余 ${eta}`);
  return parts.join(' · ');
}

function TaskRow({ task, last }: { task: DownloadTask; last: boolean }) {
  const removeTask = useAppStore((s) => s.removeTask);
  const badge = statusBadge[task.status];
  const active = isTaskActive(task);
  const file = task.files[0];

  return (
    <div className={`px-5 py-3 hover:bg-bg-secondary/60 transition-colors ${last ? '' : 'border-b border-divider'}`}>
      <div className="flex items-center gap-2.5">
        <div className="flex-1 min-w-0">
          <div className="text-[13px] font-medium text-text-primary truncate">{task.title}</div>
          <div className="text-[11px] text-text-muted mt-[3px] truncate">
            {[task.formatLabel, active ? progressText(task) : file?.split(/[\\/]/).pop()].filter(Boolean).join(' · ')}
          </div>
          {task.error && <ErrorInline error={task.error} fallbackTitle="下载失败" />}
        </div>
        <Badge tone={badge.tone}>{badge.label}</Badge>
        {active ? (
          <button onClick={() => cancelTask(task.id)} className={dangerLinkBtnClass}>取消</button>
        ) : (
          <>
            {task.status === 'completed' && file && task.kind !== 'subtitle' && (
              <button onClick={() => openFile(file).catch(() => {})} className={linkBtnClass}>打开</button>
            )}
            {task.status === 'completed' && (
              <button onClick={() => openFolder(file ?? task.outputDir).catch(() => {})} className={linkBtnClass}>所在位置</button>
            )}
            <button onClick={() => removeTask(task.id)} title="移除" className={mutedLinkBtnClass}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </>
        )}
      </div>
      {active && (
        <div className="mt-2">
          <ProgressLine
            percent={task.status === 'processing' ? 100 : task.progress?.percent ?? null}
            tone={task.status === 'processing' ? 'warning' : 'accent'}
          />
        </div>
      )}
    </div>
  );
}

export function TaskList({ title = '下载任务', filter }: { title?: string; filter?: (task: DownloadTask) => boolean }) {
  const allTasks = useAppStore((s) => s.tasks);
  const clearFinishedTasks = useAppStore((s) => s.clearFinishedTasks);
  const tasks = filter ? allTasks.filter(filter) : allTasks;
  if (tasks.length === 0) return null;

  const activeCount = tasks.filter(isTaskActive).length;
  return (
    <div className={`${cardClass} p-0 overflow-hidden`}>
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-divider">
        <div className="flex items-center gap-2">
          <h3 className={cardTitleClass}>{title}</h3>
          {activeCount > 0 && <Badge tone="accent">{activeCount} 个进行中</Badge>}
        </div>
        {activeCount < tasks.length && (
          <button onClick={clearFinishedTasks} className={linkBtnClass}>清除已结束</button>
        )}
      </div>
      <div className="max-h-80 overflow-y-auto">
        {tasks.map((task, i) => <TaskRow key={task.id} task={task} last={i === tasks.length - 1} />)}
      </div>
    </div>
  );
}
