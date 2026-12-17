import { useEffect, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import { open } from '@tauri-apps/plugin-dialog';
import { useAppStore, isTaskActive } from '../stores/useAppStore';
import { checkEngineUpdate, getEnvironment, resetEngine, updateEngine } from '../services/ytdlp';
import { AUDIO_TARGETS, VIDEO_CONTAINERS, formatBytes } from '../lib/formats';
import { ErrorNotice } from '../components/ErrorNotice';
import {
  cardClass, cardTitleClass, hintClass, inputClass, labelClass, selectClass, secondaryBtnClass,
  primaryBtnClass, PageHeader, Notice, ProgressLine, SwitchRow, Spinner, useToast,
} from '../components/common';
import type { AppSettings, EngineUpdateInfo, EngineUpdateProgress, VideoContainer } from '../types';

// limitRate is stored in yt-dlp syntax, e.g. "5M" / "500K"; a bare number means MB/s
function splitRate(rate: string): { value: string; unit: 'M' | 'K' } {
  const m = rate.trim().match(/^(\d+(?:\.\d+)?|\.\d+)\s*([KkMm]?)$/);
  if (!m) return { value: '', unit: 'M' };
  const num = parseFloat(m[1]);
  if (!Number.isFinite(num) || num <= 0) return { value: '', unit: 'M' };
  return { value: m[1], unit: m[2].toUpperCase() === 'K' ? 'K' : 'M' };
}

/** 仅保留数字和单个小数点，允许输入过程中的 "2." / "0." */
function sanitizeRateInput(raw: string): string {
  const cleaned = raw.replace(/[^\d.]/g, '');
  const dot = cleaned.indexOf('.');
  if (dot === -1) return cleaned;
  return cleaned.slice(0, dot + 1) + cleaned.slice(dot + 1).replace(/\./g, '');
}

const ADVANCED_ITEMS: { key: keyof AppSettings; label: string; desc: string }[] = [
  { key: 'keepArchive', label: '保留下载记录', desc: '保存下载历史，用于历史查询以及批量下载时跳过已下载的视频' },
];

function EngineCard() {
  const environment = useAppStore((s) => s.environment);
  const setEnvironment = useAppStore((s) => s.setEnvironment);
  const proxy = useAppStore((s) => s.settings.proxy);
  // 正在运行的任务会用到当前引擎目录，更新或重置时会被替换
  const downloading = useAppStore((s) => s.tasks.some(isTaskActive));
  const [busy, setBusy] = useState<'checking' | 'updating' | 'resetting' | null>(null);
  const [update, setUpdate] = useState<EngineUpdateInfo | null>(null);
  const [progress, setProgress] = useState<EngineUpdateProgress | null>(null);
  const [message, setMessage] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const unlisten = listen<EngineUpdateProgress>('engine-update-progress', ({ payload }) => setProgress(payload));
    return () => { unlisten.then((fn) => fn()); };
  }, []);

  const run = async (kind: NonNullable<typeof busy>, action: () => Promise<void>) => {
    setBusy(kind); setMessage(null);
    try {
      await action();
    } catch (e) {
      setMessage({ tone: 'error', text: String(e) });
    } finally {
      setBusy(null); setProgress(null);
    }
  };

  const refresh = async () => setEnvironment(await getEnvironment());

  const handleCheck = () => run('checking', async () => {
    const info = await checkEngineUpdate(proxy);
    setUpdate(info);
    if (!info.updateAvailable) setMessage({ tone: 'info', text: `已是最新版本（${info.latest}）` });
  });

  const handleUpdate = () => run('updating', async () => {
    const version = await updateEngine(proxy);
    await refresh();
    setUpdate(null);
    setMessage({ tone: 'info', text: `下载引擎已更新到 ${version}` });
  });

  const handleReset = () => run('resetting', async () => {
    await resetEngine();
    await refresh();
    setUpdate(null);
    setMessage({ tone: 'info', text: '已恢复为内置版本' });
  });

  const sourceLabel = environment?.engineSource === 'updated' ? '已在线更新' : '内置';
  const rows = [
    { label: '下载引擎', value: environment?.version ? `yt-dlp ${environment.version}（${sourceLabel}）` : null, title: environment?.ytdlp },
    { label: 'ffmpeg', value: environment?.ffmpeg && environment.ffprobe ? '已内置（含 ffprobe）' : null, title: environment?.ffmpeg },
    { label: 'JS 运行时', value: environment?.jsRuntime ? `${environment.jsRuntime}（已内置）` : null, title: environment?.jsRuntimePath },
  ];
  const percent = progress?.total ? (progress.downloaded / progress.total) * 100 : null;
  const disabled = busy !== null || downloading;

  return (
    <div className={cardClass}>
      <div className="flex items-center justify-between gap-2">
        <h3 className={cardTitleClass}>下载引擎</h3>
        <div className="flex gap-2">
          {environment?.engineSource === 'updated' && (
            <button onClick={handleReset} disabled={disabled} className={`${secondaryBtnClass} h-[30px] text-xs`}>
              恢复内置版本{environment.bundledVersion ? `（${environment.bundledVersion}）` : ''}
            </button>
          )}
          {update?.updateAvailable ? (
            <button onClick={handleUpdate} disabled={disabled} className={primaryBtnClass('sm')}>
              {busy === 'updating' && <Spinner size={12} />}
              更新到 {update.latest}
            </button>
          ) : (
            <button
              onClick={handleCheck}
              disabled={disabled || !environment?.version}
              className={`${secondaryBtnClass} h-[30px] text-xs`}
            >
              {busy === 'checking' && <Spinner size={12} />}
              检查更新
            </button>
          )}
        </div>
      </div>
      <div className="mt-3 flex flex-col gap-2">
        {rows.map((row) => (
          <div key={row.label} className="flex gap-3 text-xs">
            <span className="w-[72px] text-text-secondary shrink-0">{row.label}</span>
            <span
              title={row.title ?? undefined}
              className={`flex-1 min-w-0 truncate ${row.value ? 'text-text-primary' : 'text-error'}`}
            >
              {environment ? row.value ?? '缺失，请重新安装 xFetch' : '检测中…'}
            </span>
          </div>
        ))}
      </div>
      {busy === 'updating' && (
        <div className="mt-3">
          <ProgressLine percent={progress?.stage === 'installing' ? 100 : percent} />
          <p className={hintClass}>
            {progress?.stage === 'installing'
              ? '正在校验并安装…'
              : progress?.total ? `正在下载 ${formatBytes(progress.downloaded)} / ${formatBytes(progress.total)}` : '正在连接…'}
          </p>
        </div>
      )}
      {downloading && <p className={hintClass}>有任务正在下载，完成后才能更新或重置引擎</p>}
      <p className={hintClass}>
        引擎更新来自 yt-dlp 官方 GitHub 发布，下载后会校验 SHA256；如果「网络设置」中配置了代理，也会经由代理下载。
      </p>
      {message && (message.tone === 'error'
        ? <ErrorNotice error={message.text} fallbackTitle="引擎更新失败" />
        : <Notice>{message.text}</Notice>)}
    </div>
  );
}

export function SettingsPage() {
  const settings = useAppStore((s) => s.settings);
  const setSettings = useAppStore((s) => s.setSettings);
  const resetSettings = useAppStore((s) => s.resetSettings);
  const { toast, show } = useToast();

  const initialRate = splitRate(settings.limitRate);
  const [rateInput, setRateInput] = useState(initialRate.value);
  const [rateUnit, setRateUnit] = useState<'M' | 'K'>(initialRate.unit);

  const commitRate = (value: string, unit: 'M' | 'K') => {
    const num = parseFloat(value);
    if (Number.isFinite(num) && num > 0) {
      setSettings({ limitRate: `${String(num)}${unit}` });
    } else {
      setSettings({ limitRate: '' });
    }
  };

  const handleRateChange = (raw: string) => {
    const cleaned = sanitizeRateInput(raw);
    setRateInput(cleaned);
    commitRate(cleaned, rateUnit);
  };

  const handleRateBlur = () => {
    const num = parseFloat(rateInput);
    if (Number.isFinite(num) && num > 0) {
      const normalized = String(num);
      setRateInput(normalized);
      setSettings({ limitRate: `${normalized}${rateUnit}` });
    } else {
      setRateInput('');
      setSettings({ limitRate: '' });
    }
  };

  const handleUnitChange = (unit: 'M' | 'K') => {
    setRateUnit(unit);
    commitRate(rateInput, unit);
  };

  const handleReset = () => {
    resetSettings();
    setRateInput('');
    setRateUnit('M');
    show('已恢复默认设置');
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="设置" subtitle="配置下载参数和应用偏好，修改后自动保存" />

      {/* 常规设置 */}
      <div className={cardClass}>
        <h3 className={cardTitleClass}>常规设置</h3>
        <div className="mt-4 flex flex-col gap-4">
          <div>
            <label className={labelClass}>默认保存路径</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={settings.defaultOutputPath}
                onChange={(e) => setSettings({ defaultOutputPath: e.target.value })}
                className={`${inputClass} flex-1`}
              />
              <button
                onClick={async () => {
                  const path = await open({ directory: true, title: '选择保存路径' });
                  if (typeof path === 'string') setSettings({ defaultOutputPath: path });
                }}
                className={secondaryBtnClass}
              >
                浏览
              </button>
            </div>
          </div>
          <div>
            <label className={labelClass}>文件名模板</label>
            <input
              type="text"
              value={settings.filenameTemplate}
              onChange={(e) => setSettings({ filenameTemplate: e.target.value })}
              className={inputClass}
            />
            <p className={hintClass}>可用变量: %(title)s, %(id)s, %(uploader)s, %(upload_date)s, %(height)sp；用 / 可建立子目录</p>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className={labelClass}>默认视频格式</label>
              <select
                value={settings.defaultVideoFormat}
                onChange={(e) => setSettings({ defaultVideoFormat: e.target.value })}
                className={selectClass}
              >
                <option value="best">最佳质量</option>
                <option value="1080p">1080p</option>
                <option value="720p">720p</option>
                <option value="480p">480p</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>视频封装格式</label>
              <select
                value={settings.videoContainer}
                onChange={(e) => setSettings({ videoContainer: e.target.value as VideoContainer })}
                className={selectClass}
              >
                {VIDEO_CONTAINERS.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
              </select>
            </div>
            <div>
              <label className={labelClass}>默认音频格式</label>
              <select
                value={settings.defaultAudioFormat}
                onChange={(e) => setSettings({ defaultAudioFormat: e.target.value })}
                className={selectClass}
              >
                {AUDIO_TARGETS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* 网络设置 */}
      <div className={cardClass}>
        <h3 className={cardTitleClass}>网络设置</h3>
        <div className="mt-4 flex flex-col gap-4">
          <div>
            <label className={labelClass}>代理服务器</label>
            <input
              type="text"
              value={settings.proxy}
              onChange={(e) => setSettings({ proxy: e.target.value })}
              placeholder="socks5://127.0.0.1:1080"
              className={inputClass}
            />
            <p className={hintClass}>支持 HTTP/HTTPS/SOCKS5 代理，解析和下载都会使用</p>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>下载限速</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="decimal"
                  value={rateInput}
                  onChange={(e) => handleRateChange(e.target.value)}
                  onBlur={handleRateBlur}
                  placeholder="不限制"
                  className={`${inputClass} flex-1`}
                />
                <select
                  value={rateUnit}
                  onChange={(e) => handleUnitChange(e.target.value as 'M' | 'K')}
                  className={`${selectClass} w-[84px]`}
                >
                  <option value="M">MB/s</option>
                  <option value="K">KB/s</option>
                </select>
              </div>
            </div>
            <div>
              <label className={labelClass}>重试次数</label>
              <input
                type="number"
                min={0}
                value={settings.retries}
                onChange={(e) => {
                  const n = parseInt(e.target.value, 10);
                  setSettings({ retries: Number.isNaN(n) ? 10 : Math.max(0, n) });
                }}
                className={inputClass}
              />
            </div>
          </div>
          <div>
            <label className={labelClass}>并发分片数</label>
            <select
              value={String(settings.concurrentFragments)}
              onChange={(e) => setSettings({ concurrentFragments: parseInt(e.target.value, 10) })}
              className={selectClass}
            >
              <option value="1">1</option>
              <option value="3">3</option>
              <option value="5">5</option>
              <option value="10">10</option>
            </select>
            <p className={hintClass}>同时下载的视频分片数量（对 HLS/DASH 有效），提高速度但增加带宽占用</p>
          </div>
        </div>
      </div>

      <EngineCard />

      {/* 高级设置 */}
      <div className={cardClass}>
        <h3 className={cardTitleClass}>高级设置</h3>
        <div className="mt-1.5">
          {ADVANCED_ITEMS.map((item, i) => (
            <SwitchRow
              key={item.key}
              label={item.label}
              desc={item.desc}
              last={i === ADVANCED_ITEMS.length - 1}
              checked={!!settings[item.key]}
              onChange={(on) => setSettings({ [item.key]: on })}
            />
          ))}
        </div>
      </div>

      {/* Actions */}
      <div className="flex gap-3">
        <button onClick={handleReset} className={`${secondaryBtnClass} h-10 px-5 text-sm`}>
          恢复默认
        </button>
      </div>
      {toast}
    </div>
  );
}
