import { useState } from 'react';
import { open } from '@tauri-apps/plugin-dialog';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../stores/useAppStore';
import { networkOptions, parseVideo } from '../services/ytdlp';
import { startTask } from '../services/downloads';
import { TaskList } from '../components/TaskList';
import { ErrorNotice } from '../components/ErrorNotice';
import {
  cardClass, cardTitleClass, inputClass, selectClass, secondaryBtnClass, linkBtnClass,
  primaryBtnClass, PageHeader, Notice, Badge, Switch, SwitchRow, Radio, Spinner, useToast,
} from '../components/common';
import {
  AUDIO_TARGETS, VIDEO_CONTAINERS, audioFormats, audioSelector, audioTargetLabel,
  formatDetail, formatLabel, formatSize, pickDefaultVideo, videoFormats, videoSelector,
} from '../lib/formats';
import { isFeaturedAuto, listSubtitles, subtitleOptions } from '../lib/subtitles';
import { extractUrl, isSafeHttpUrl } from '../lib/url';
import { videoKey } from '../lib/video';
import type { BatchItem, Format, PostProcessingOptions, VideoContainer, VideoInfo } from '../types';

const POST_PROCESSING_ITEMS: { key: keyof PostProcessingOptions; label: string; desc: string }[] = [
  { key: 'embedSubs', label: '嵌入字幕', desc: '将「字幕」标签中勾选的字幕嵌入视频文件' },
  { key: 'embedThumbnail', label: '嵌入封面', desc: '将缩略图作为封面嵌入' },
  { key: 'embedMetadata', label: '嵌入元数据', desc: '添加标题、作者等信息' },
  { key: 'embedChapters', label: '嵌入章节', desc: '添加视频章节标记' },
  { key: 'sponsorblockRemove', label: '去除广告片段', desc: '通过 SponsorBlock 移除赞助内容（仅 YouTube）' },
];

function FormatRow({ selected, onClick, label, detail, size, badge, square = false }: {
  selected: boolean; onClick: () => void; label: string; detail: string; size?: string; badge?: string; square?: boolean;
}) {
  return (
    <div
      onClick={onClick}
      className={`flex items-center gap-4 px-5 py-3 cursor-pointer transition-colors ${
        selected ? 'bg-accent-subtle hover:bg-accent-light/70' : 'bg-transparent hover:bg-bg-secondary/70'
      }`}
    >
      <Radio checked={selected} square={square} />
      <div className="w-24 text-[13px] font-semibold text-text-primary truncate">{label}</div>
      <div className="flex-1 min-w-0 text-xs text-text-secondary truncate">{detail}</div>
      {badge && <Badge tone="success">{badge}</Badge>}
      {size !== undefined && <div className="w-20 text-xs text-text-muted text-right tabular-nums">{size}</div>}
    </div>
  );
}

function CookieCard() {
  const settings = useAppStore((s) => s.settings);
  const setSettings = useAppStore((s) => s.setSettings);
  const useFile = !!settings.cookieFile;

  return (
    <div className={`${cardClass} mt-3 px-4 py-3.5 rounded-[10px]`}>
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[13px] font-medium text-text-primary">启用 Cookie</div>
          <div className="text-[11px] text-text-muted mt-0.5">解析抖音、YouTube 等需要登录或人机验证的网站时使用</div>
        </div>
        <Switch checked={settings.cookieEnabled} onChange={(on) => setSettings({ cookieEnabled: on })} />
      </div>
      {settings.cookieEnabled && (
        <div className="mt-3 pt-3 border-t border-divider flex flex-col gap-2">
          <div
            onClick={() => setSettings({ cookieFile: '' })}
            className={`flex items-start gap-2.5 px-3 py-2.5 rounded-lg cursor-pointer border transition-colors ${
              !useFile
                ? 'bg-accent-subtle border-accent'
                : 'bg-transparent border-transparent hover:bg-bg-secondary/70'
            }`}
          >
            <div className="mt-px"><Radio checked={!useFile} /></div>
            <div className="flex-1">
              <div className="text-xs font-medium text-text-primary">从浏览器获取</div>
              <div className="text-[11px] text-text-muted mt-0.5">选择浏览器，自动读取 Cookie（需先在该浏览器登录网站）</div>
              {!useFile && (
                <select
                  value={settings.cookieSource}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => setSettings({ cookieSource: e.target.value })}
                  className={`${selectClass} h-[30px] px-2 mt-1.5 rounded-md text-xs`}
                >
                  <option value="chrome">Chrome</option>
                  <option value="firefox">Firefox</option>
                  <option value="safari">Safari</option>
                  <option value="edge">Edge</option>
                  <option value="brave">Brave</option>
                  <option value="chromium">Chromium</option>
                </select>
              )}
            </div>
          </div>
          <div
            className={`flex items-start gap-2.5 px-3 py-2.5 rounded-lg border transition-colors ${
              useFile
                ? 'bg-accent-subtle border-accent'
                : 'bg-transparent border-transparent hover:bg-bg-secondary/70'
            }`}
          >
            <div className="mt-px"><Radio checked={useFile} /></div>
            <div className="flex-1">
              <div className="text-xs font-medium text-text-primary">手动选择 Cookie 文件</div>
              <div className="text-[11px] text-text-muted mt-0.5">选择导出的 Netscape 格式 cookies.txt 文件</div>
              <div className="flex gap-1.5 mt-1.5">
                <input
                  type="text"
                  readOnly
                  value={settings.cookieFile.split(/[\\/]/).pop() ?? ''}
                  placeholder="未选择文件"
                  className={`${inputClass} flex-1 h-[30px] px-2 rounded-md text-[11px]`}
                />
                <button
                  onClick={async () => {
                    const file = await open({ filters: [{ name: 'Cookie 文件', extensions: ['txt'] }], title: '选择 Cookie 文件' });
                    if (typeof file === 'string') setSettings({ cookieFile: file });
                  }}
                  className={`${secondaryBtnClass} h-[30px] px-2.5 rounded-md text-[11px]`}
                >
                  选择
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function PlaylistCard({ info }: { info: VideoInfo }) {
  const setBatchUrls = useAppStore((s) => s.setBatchUrls);
  const setBatchItems = useAppStore((s) => s.setBatchItems);
  const batchRunning = useAppStore((s) => s.batchRunning);
  const setCurrentPage = useAppStore((s) => s.setCurrentPage);
  const entries = (info.entries ?? []).filter((e) => e.url || e.webpage_url);

  const sendToBatch = () => {
    const items: BatchItem[] = entries.map((e, i) => ({
      id: `p${Date.now()}-${i}`,
      url: (e.url || e.webpage_url)!,
      status: 'ready',
      title: e.title,
      videoKey: videoKey(e.ie_key, e.id),
    }));
    setBatchUrls(items.map((i) => i.url).join('\n'));
    setBatchItems(items);
    setCurrentPage('batch');
  };

  return (
    <div className={`${cardClass} p-0 overflow-hidden`}>
      <div className="px-5 py-4 border-b border-divider flex items-center gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <Badge tone="accent">播放列表</Badge>
            <h3 className={`${cardTitleClass} truncate`}>{info.title}</h3>
          </div>
          <div className="text-xs text-text-secondary mt-1.5">
            {[info.uploader || info.channel, `${entries.length} 个视频`].filter(Boolean).join(' · ')}
          </div>
        </div>
        <button onClick={sendToBatch} disabled={entries.length === 0 || batchRunning} className={primaryBtnClass('md')}>
          全部添加到批量下载
        </button>
      </div>
      <div className="max-h-[280px] overflow-y-auto">
        {entries.map((e, i) => (
          <div
            key={`${e.id}-${i}`}
            className={`flex gap-3 px-5 py-2.5 text-xs hover:bg-bg-secondary/60 transition-colors ${
              i < entries.length - 1 ? 'border-b border-divider' : ''
            }`}
          >
            <span className="w-7 text-text-muted tabular-nums">{i + 1}</span>
            <span className="flex-1 min-w-0 text-text-primary truncate">{e.title || e.url || e.webpage_url}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DownloadPage() {
  // 按需订阅：下载进度每 0.5 秒更新一次 tasks，不应让整页随之重绘
  const {
    currentUrl, setCurrentUrl, videoInfo, setVideoInfo,
    isParsing, setIsParsing, parseError, setParseError,
    formatTab, setFormatTab, selection, setSelection,
    audioTarget, setAudioTarget, subtitleKeys, setSubtitleKeys,
    postProcessing, setPostProcessing,
    settings, setSettings, environment,
  } = useAppStore(useShallow((s) => ({
    currentUrl: s.currentUrl, setCurrentUrl: s.setCurrentUrl, videoInfo: s.videoInfo, setVideoInfo: s.setVideoInfo,
    isParsing: s.isParsing, setIsParsing: s.setIsParsing, parseError: s.parseError, setParseError: s.setParseError,
    formatTab: s.formatTab, setFormatTab: s.setFormatTab, selection: s.selection, setSelection: s.setSelection,
    audioTarget: s.audioTarget, setAudioTarget: s.setAudioTarget, subtitleKeys: s.subtitleKeys, setSubtitleKeys: s.setSubtitleKeys,
    postProcessing: s.postProcessing, setPostProcessing: s.setPostProcessing,
    settings: s.settings, setSettings: s.setSettings, environment: s.environment,
  })));
  const hasTasks = useAppStore((s) => s.tasks.length > 0);
  const [showAllAuto, setShowAllAuto] = useState(false);
  const { toast, show } = useToast();

  const formats = videoInfo?.formats ?? [];
  const videos = videoFormats(formats);
  const audios = audioFormats(formats);
  const subtitles = listSubtitles(videoInfo);
  const officialSubs = subtitles.filter((s) => s.source === 'official');
  const autoSubs = subtitles.filter((s) => s.source === 'auto');
  const visibleAutoSubs = showAllAuto ? autoSubs : autoSubs.filter(isFeaturedAuto);
  const isPlaylist = videoInfo?._type === 'playlist';
  const selectedFormat: Format | null = formats.find((f) => f.format_id === selection.formatId) ?? null;
  const thumbnailUrl = isSafeHttpUrl(videoInfo?.thumbnail) ? videoInfo.thumbnail.trim() : null;
  const missingEmbedSubSelection =
    selection.kind === 'video' && postProcessing.embedSubs && subtitles.length > 0 && subtitleKeys.length === 0;

  const handleParse = async () => {
    const url = extractUrl(currentUrl);
    if (!url || isParsing) return;
    if (url !== currentUrl) setCurrentUrl(url);
    setIsParsing(true); setParseError(null); setVideoInfo(null);
    try {
      const info = await parseVideo(url, networkOptions(settings));
      setVideoInfo(info);
      const preferred = pickDefaultVideo(info.formats ?? [], settings.defaultVideoFormat);
      setSelection({ kind: 'video', formatId: preferred?.format_id ?? null });
      setSubtitleKeys([]);
      setFormatTab('video');
    } catch (error) {
      setParseError(String(error));
    } finally {
      setIsParsing(false);
    }
  };

  const mediaLabel = selection.kind === 'video'
    ? `${selectedFormat ? formatLabel(selectedFormat) : '最佳质量'} · ${settings.videoContainer.toUpperCase()}`
    : `${selectedFormat ? formatLabel(selectedFormat) : '最佳音质'} → ${audioTargetLabel(audioTarget)}`;

  const handleDownload = () => {
    if (!videoInfo) return;
    const isVideo = selection.kind === 'video';
    startTask({
      url: videoInfo.webpage_url || extractUrl(currentUrl),
      title: videoInfo.title,
      videoKey: videoKey(videoInfo.extractor_key, videoInfo.id),
      kind: isVideo ? 'video' : 'audio',
      formatLabel: mediaLabel,
      sizeLabel: formatSize(selectedFormat),
      options: isVideo
        ? {
          format: videoSelector(selectedFormat),
          mergeFormat: settings.videoContainer,
          // 嵌入时由 ffmpeg 转为容器支持的格式，单独保存时才需要转换
          subtitles: subtitleOptions(subtitleKeys, postProcessing.embedSubs ? undefined : settings.subtitleFormat),
        }
        : { format: audioSelector(selectedFormat), extractAudio: audioTarget },
      postProcessing: isVideo ? postProcessing : { ...postProcessing, embedSubs: false },
    });
    show('已加入下载任务');
  };

  const toggleSubtitle = (key: string) =>
    setSubtitleKeys(subtitleKeys.includes(key) ? subtitleKeys.filter((k) => k !== key) : [...subtitleKeys, key]);

  const tabCounts = { video: videos.length + 1, audio: audios.length + 1, subtitle: subtitles.length };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="下载视频" subtitle="粘贴视频链接，选择格式，开始下载">
        <CookieCard />
        {environment && !environment.version && (
          <Notice tone="error">下载引擎缺失或无法运行，请重新安装 xFetch</Notice>
        )}
        {environment?.version && !environment.ffmpeg && (
          <Notice tone="warning">内置 ffmpeg 缺失：合并音视频、提取音频、嵌入字幕/封面将无法使用，请重新安装 xFetch</Notice>
        )}
      </PageHeader>

      {/* URL Input */}
      <div className={cardClass}>
        <div className="flex gap-3">
          <input
            type="text"
            value={currentUrl}
            onChange={(e) => setCurrentUrl(e.target.value)}
            placeholder="输入 YouTube、Bilibili 等视频或播放列表链接..."
            onKeyDown={(e) => e.key === 'Enter' && !isParsing && handleParse()}
            className={`${inputClass} flex-1 h-10 px-4`}
          />
          <button
            onClick={handleParse}
            disabled={isParsing || !currentUrl.trim()}
            className={primaryBtnClass('md', 'h-10')}
          >
            {isParsing && <Spinner size={14} />}
            {isParsing ? '解析中...' : '解析'}
          </button>
        </div>
        {parseError && <ErrorNotice error={parseError} fallbackTitle="解析失败" />}
      </div>

      {videoInfo && isPlaylist && <PlaylistCard info={videoInfo} />}

      {/* Video Info */}
      {videoInfo && !isPlaylist && (
        <div className={cardClass}>
          <div className="flex gap-4">
            <div className="w-40 h-[90px] bg-bg-secondary rounded-[10px] overflow-hidden shrink-0">
              {thumbnailUrl ? (
                <img src={thumbnailUrl} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="var(--color-text-tertiary)" strokeWidth="1.5">
                    <polygon points="5 3 19 12 5 21 5 3" />
                  </svg>
                </div>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="text-sm font-semibold text-text-primary leading-snug">{videoInfo.title}</h3>
              <div className="flex items-center gap-2 mt-2 text-xs text-text-secondary flex-wrap">
                {[
                  videoInfo.uploader || videoInfo.channel,
                  videoInfo.duration_string,
                  videoInfo.view_count != null ? `${videoInfo.view_count.toLocaleString()} 次观看` : null,
                  videoInfo.extractor_key,
                ]
                  .filter(Boolean)
                  .map((text, i) => (
                    <span key={i} className="flex items-center gap-2">
                      {i > 0 && <span className="w-[3px] h-[3px] rounded-full bg-text-muted" />}
                      {text}
                    </span>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Format Selection */}
      {videoInfo && !isPlaylist && (
        <div className={`${cardClass} p-0 overflow-hidden`}>
          <div className="flex items-center justify-between px-5 py-4 border-b border-divider">
            <h3 className={cardTitleClass}>选择格式</h3>
            <div className="inline-flex gap-0.5 p-0.5 bg-divider rounded-lg">
              {(['video', 'audio', 'subtitle'] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setFormatTab(tab)}
                  className={`h-7 px-3 rounded-md text-xs font-medium border-0 cursor-pointer transition-colors ${
                    formatTab === tab
                      ? 'bg-bg text-text-primary shadow-xs'
                      : 'bg-transparent text-text-muted hover:text-text-secondary'
                  }`}
                >
                  {{ video: '视频', audio: '仅音频', subtitle: '字幕' }[tab]}{' '}
                  {tabCounts[tab] > 0 && <span className="text-text-muted">{tabCounts[tab]}</span>}
                </button>
              ))}
            </div>
          </div>

          {formatTab === 'video' && (
            <div className="flex items-center gap-2.5 px-5 py-2.5 border-b border-divider text-xs text-text-secondary">
              封装格式
              <select
                value={settings.videoContainer}
                onChange={(e) => setSettings({ videoContainer: e.target.value as VideoContainer })}
                className={`${selectClass} w-[140px] h-[30px] text-xs`}
              >
                {VIDEO_CONTAINERS.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
              </select>
              <span className="text-[11px] text-text-muted">合并音视频时使用的容器格式</span>
            </div>
          )}

          {formatTab === 'audio' && (
            <div className="flex items-center gap-2.5 px-5 py-2.5 border-b border-divider text-xs text-text-secondary">
              转换为
              <select
                value={audioTarget}
                onChange={(e) => setAudioTarget(e.target.value)}
                className={`${selectClass} w-[140px] h-[30px] text-xs`}
              >
                {AUDIO_TARGETS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
          )}

          <div className="max-h-[300px] overflow-y-auto">
            {formatTab === 'video' && (
              <>
                <FormatRow
                  selected={selection.kind === 'video' && selection.formatId === null}
                  onClick={() => setSelection({ kind: 'video', formatId: null })}
                  label="最佳质量"
                  detail="自动选择最高画质并合并最佳音轨"
                  badge="推荐"
                  size="-"
                />
                {videos.map((f) => (
                  <FormatRow
                    key={f.format_id}
                    selected={selection.kind === 'video' && selection.formatId === f.format_id}
                    onClick={() => setSelection({ kind: 'video', formatId: f.format_id })}
                    label={formatLabel(f)}
                    detail={formatDetail(f)}
                    size={formatSize(f)}
                  />
                ))}
              </>
            )}
            {formatTab === 'audio' && (
              <>
                <FormatRow
                  selected={selection.kind === 'audio' && selection.formatId === null}
                  onClick={() => setSelection({ kind: 'audio', formatId: null })}
                  label="最佳音质"
                  detail="自动选择最高音质的音轨"
                  badge="推荐"
                  size="-"
                />
                {audios.map((f) => (
                  <FormatRow
                    key={f.format_id}
                    selected={selection.kind === 'audio' && selection.formatId === f.format_id}
                    onClick={() => setSelection({ kind: 'audio', formatId: f.format_id })}
                    label={formatLabel(f)}
                    detail={formatDetail(f)}
                    size={formatSize(f)}
                  />
                ))}
              </>
            )}
            {formatTab === 'subtitle' && (subtitles.length === 0 ? (
              <div className="py-10 px-5 text-center text-[13px] text-text-muted">该视频没有可用字幕</div>
            ) : (
              <>
                <div className="px-5 py-2.5 text-xs text-text-secondary bg-accent-subtle">
                  {postProcessing.embedSubs
                    ? '勾选的字幕会嵌入到视频文件中'
                    : `勾选的字幕会另存为 ${settings.subtitleFormat === 'original' ? '原始格式' : settings.subtitleFormat.toUpperCase()} 文件（可在下方开启「嵌入字幕」）`}
                </div>
                {[...officialSubs, ...visibleAutoSubs].map((s) => (
                  <FormatRow
                    key={s.key}
                    square
                    selected={subtitleKeys.includes(s.key)}
                    onClick={() => toggleSubtitle(s.key)}
                    label={s.lang}
                    detail={s.name}
                    badge={s.source === 'official' ? '官方' : undefined}
                  />
                ))}
                {(autoSubs.length > visibleAutoSubs.length || showAllAuto) && (
                  <div className="px-5 py-2">
                    <button onClick={() => setShowAllAuto(!showAllAuto)} className={linkBtnClass}>
                      {showAllAuto ? '收起自动翻译字幕' : `显示全部自动字幕（${autoSubs.length}）`}
                    </button>
                  </div>
                )}
              </>
            ))}
          </div>
        </div>
      )}

      {/* Post Processing */}
      {videoInfo && !isPlaylist && (
        <div className={cardClass}>
          <h3 className={cardTitleClass}>后处理选项</h3>
          <div className="mt-1.5">
            {POST_PROCESSING_ITEMS.map((item, i) => (
              <SwitchRow
                key={item.key}
                label={item.label}
                desc={item.desc}
                last={i === POST_PROCESSING_ITEMS.length - 1}
                checked={postProcessing[item.key]}
                onChange={(on) => setPostProcessing({ [item.key]: on })}
              />
            ))}
          </div>
        </div>
      )}

      {/* Actions */}
      {videoInfo && !isPlaylist && (
        <div>
          {missingEmbedSubSelection && (
            <Notice tone="warning" className="mt-0 mb-3 flex items-center justify-between gap-3">
              <span>已开启「嵌入字幕」，但尚未在上方「字幕」标签勾选要嵌入的语言</span>
              <button
                type="button"
                onClick={() => setFormatTab('subtitle')}
                className="bg-transparent border-0 p-0 text-xs font-semibold text-warning-text hover:underline cursor-pointer shrink-0"
              >
                去选择字幕 →
              </button>
            </Notice>
          )}
          <div className="flex gap-3">
            <button
              onClick={handleDownload}
              className={primaryBtnClass('lg', 'flex-1 shadow-[0_2px_8px_rgba(0,113,227,0.3)]')}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              {selection.kind === 'video' ? '下载视频' : '下载音频'} · {mediaLabel}
              {selection.kind === 'video' && subtitleKeys.length > 0 && ` + ${subtitleKeys.length} 个字幕`}
            </button>
            <button
              onClick={async () => {
                const path = await open({ directory: true, title: '选择保存路径' });
                if (typeof path === 'string') setSettings({ defaultOutputPath: path });
              }}
              className={`${secondaryBtnClass} h-11 px-5 rounded-[10px] text-sm`}
            >
              选择路径
            </button>
          </div>
          <p className="mt-2 text-[11px] text-text-muted">保存到：{settings.defaultOutputPath}</p>
        </div>
      )}

      <TaskList />

      {/* Empty State */}
      {!videoInfo && !isParsing && !hasTasks && (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="w-16 h-16 bg-divider rounded-2xl flex items-center justify-center mb-4">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--color-text-tertiary)" strokeWidth="1.5">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
          </div>
          <h3 className="text-[15px] font-semibold text-text-primary mb-1">开始下载</h3>
          <p className="text-[13px] text-text-secondary">在上方粘贴视频链接，点击解析按钮</p>
        </div>
      )}

      {toast}
    </div>
  );
}
