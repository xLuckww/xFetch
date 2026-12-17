import { useState } from 'react';
import { useAppStore, isTaskActive } from '../stores/useAppStore';
import { networkOptions, parseVideo } from '../services/ytdlp';
import { startTask } from '../services/downloads';
import { TaskList } from '../components/TaskList';
import { ErrorNotice } from '../components/ErrorNotice';
import { isFeaturedAuto, listSubtitles, subtitleOptions, type SubtitleEntry } from '../lib/subtitles';
import { extractUrl } from '../lib/url';
import {
  cardClass, cardTitleClass, inputClass, labelClass, selectClass, linkBtnClass,
  primaryBtnClass, PageHeader, Badge, SwitchRow, Spinner,
} from '../components/common';

const SUBTITLE_FORMATS = [
  { value: 'srt', label: 'SRT' },
  { value: 'vtt', label: 'VTT' },
  { value: 'ass', label: 'ASS' },
  { value: 'lrc', label: 'LRC' },
  { value: 'original', label: '原始格式' },
];

export function SubtitlePage() {
  const url = useAppStore((s) => s.subtitleUrl);
  const setUrl = useAppStore((s) => s.setSubtitleUrl);
  const info = useAppStore((s) => s.subtitleInfo);
  const isParsing = useAppStore((s) => s.subtitleParsing);
  const error = useAppStore((s) => s.subtitleError);
  const settings = useAppStore((s) => s.settings);
  const setSettings = useAppStore((s) => s.setSettings);
  const postProcessing = useAppStore((s) => s.postProcessing);
  const setPostProcessing = useAppStore((s) => s.setPostProcessing);
  const tasks = useAppStore((s) => s.tasks);
  const [showAllAuto, setShowAllAuto] = useState(false);

  const subtitles = listSubtitles(info);
  const official = subtitles.filter((s) => s.source === 'official');
  const auto = subtitles.filter((s) => s.source === 'auto');
  const visible = [...official, ...(showAllAuto ? auto : auto.filter(isFeaturedAuto))];
  const formatName = SUBTITLE_FORMATS.find((f) => f.value === settings.subtitleFormat)?.label ?? settings.subtitleFormat;

  const handleParse = async () => {
    const store = useAppStore.getState();
    if (store.subtitleParsing) return;
    const target = extractUrl(url);
    if (!target) return;
    if (target !== url) store.setSubtitleUrl(target);
    store.setSubtitleParsing(true);
    store.setSubtitleError(null);
    store.setSubtitleInfo(null);
    try {
      const parsed = await parseVideo(target, networkOptions(store.settings));
      if (parsed._type === 'playlist') throw new Error('请粘贴单个视频的链接，播放列表暂不支持批量下载字幕');
      useAppStore.getState().setSubtitleInfo(parsed);
    } catch (e) {
      useAppStore.getState().setSubtitleError(e instanceof Error ? e.message : String(e));
    } finally {
      useAppStore.getState().setSubtitleParsing(false);
    }
  };

  const videoUrl = info?.webpage_url || url.trim();
  const tagFor = (entry: SubtitleEntry) => `${videoUrl}#${entry.key}`;
  const taskFor = (entry: SubtitleEntry) => tasks.find((t) => t.tag === tagFor(entry));

  const download = (entry: SubtitleEntry) => {
    if (!info) return;
    startTask({
      url: videoUrl,
      title: `${info.title} [${entry.lang}]`,
      kind: 'subtitle',
      formatLabel: `${entry.name} · ${formatName}`,
      tag: tagFor(entry),
      options: { skipDownload: true, subtitles: subtitleOptions([entry.key], settings.subtitleFormat) },
    });
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="字幕管理" subtitle="单独下载视频字幕，或设置下载视频时的字幕处理方式" />

      <div className={cardClass}>
        <div className="flex gap-3">
          <input
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="输入视频链接，查看可用字幕..."
            onKeyDown={(e) => e.key === 'Enter' && !isParsing && handleParse()}
            className={`${inputClass} flex-1 h-10 px-4`}
          />
          <button
            onClick={handleParse}
            disabled={isParsing || !url.trim()}
            className={primaryBtnClass('md', 'h-10')}
          >
            {isParsing && <Spinner size={14} />}
            {isParsing ? '解析中...' : '获取字幕'}
          </button>
        </div>
        {error && <ErrorNotice error={error} fallbackTitle="获取字幕失败" />}
      </div>

      {/* 可用字幕 */}
      {info && (
        <div className={`${cardClass} p-0 overflow-hidden`}>
          <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-divider">
            <h3 className={`${cardTitleClass} truncate`}>{info.title}</h3>
            <Badge tone="success">{official.length} 官方 · {auto.length} 自动</Badge>
          </div>
          {visible.length === 0 ? (
            <div className="py-10 px-5 text-center text-[13px] text-text-muted">该视频没有可用字幕</div>
          ) : (
            <div className="max-h-[360px] overflow-y-auto">
              {visible.map((sub, i) => {
                const task = taskFor(sub);
                const active = !!(task && isTaskActive(task));
                return (
                  <div
                    key={sub.key}
                    className={`flex items-center gap-3 px-5 py-3 hover:bg-bg-secondary/60 transition-colors ${
                      i < visible.length - 1 ? 'border-b border-divider' : ''
                    }`}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="text-[13px] font-medium text-text-primary">{sub.name}</div>
                      <div className="text-[11px] text-text-muted mt-0.5">{sub.lang}</div>
                    </div>
                    <Badge tone={sub.source === 'official' ? 'accent' : 'neutral'}>
                      {sub.source === 'official' ? '官方' : '自动'}
                    </Badge>
                    {task?.status === 'completed' && <span className="text-xs text-success">已下载</span>}
                    {task?.status === 'error' && <span className="text-xs text-error">失败</span>}
                    <button disabled={active} onClick={() => download(sub)} className={linkBtnClass}>
                      {active ? <Spinner size={14} /> : (
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                          <polyline points="7 10 12 15 17 10" />
                          <line x1="12" y1="15" x2="12" y2="3" />
                        </svg>
                      )}
                      下载
                    </button>
                  </div>
                );
              })}
              {auto.length > auto.filter(isFeaturedAuto).length && (
                <div className="px-5 py-2 border-t border-divider">
                  <button onClick={() => setShowAllAuto(!showAllAuto)} className={linkBtnClass}>
                    {showAllAuto ? '收起自动翻译字幕' : `显示全部自动字幕（${auto.length}）`}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <TaskList title="字幕任务" filter={(t) => t.kind === 'subtitle'} />

      {/* 字幕设置 */}
      <div className={cardClass}>
        <h3 className={cardTitleClass}>字幕设置</h3>
        <div className="mt-4">
          <label className={labelClass}>输出格式</label>
          <select
            value={settings.subtitleFormat}
            onChange={(e) => setSettings({ subtitleFormat: e.target.value })}
            className={selectClass}
          >
            {SUBTITLE_FORMATS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
          </select>
          <p className="mt-1.5 text-[11px] text-text-muted">转换格式需要 ffmpeg；单独下载和下载视频时另存的字幕都使用此格式</p>
        </div>
        <div className="mt-1.5">
          <SwitchRow
            label="嵌入到视频"
            desc="下载视频时，将「下载」页勾选的字幕嵌入视频文件"
            last
            checked={postProcessing.embedSubs}
            onChange={(on) => setPostProcessing({ embedSubs: on })}
          />
        </div>
      </div>
    </div>
  );
}
