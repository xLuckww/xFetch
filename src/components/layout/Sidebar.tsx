import { Download, Stack, Clock, FileText, Gear, Heart } from '@phosphor-icons/react';
import { useAppStore, isTaskActive } from '../../stores/useAppStore';

const navItems = [
  { id: 'download' as const, label: '下载', icon: Download },
  { id: 'batch' as const, label: '批量下载', icon: Stack },
  { id: 'history' as const, label: '历史记录', icon: Clock },
  { id: 'subtitle' as const, label: '字幕管理', icon: FileText },
  { id: 'settings' as const, label: '设置', icon: Gear },
  { id: 'donate' as const, label: '赞赏', icon: Heart },
];

export function Sidebar() {
  const currentPage = useAppStore((s) => s.currentPage);
  const setCurrentPage = useAppStore((s) => s.setCurrentPage);
  const environment = useAppStore((s) => s.environment);
  const activeTasks = useAppStore((s) => s.tasks.filter(isTaskActive).length);
  const engineOk = !!environment?.version;

  return (
    <aside className="w-[200px] h-full bg-sidebar border-r border-border-light flex flex-col select-none shrink-0">
      {/* Logo */}
      <div className="px-5 pt-5 pb-4 shrink-0">
        <div className="flex items-center gap-2.5">
          <img src="/logo.png" alt="xFetch" className="w-9 h-9 rounded-[10px] shrink-0 shadow-xs" />
          <div>
            <div className="text-base font-semibold text-text-primary tracking-[-0.01em] leading-none">xFetch</div>
            <div className="text-[11px] text-text-muted mt-[3px]">视频下载工具</div>
          </div>
        </div>
      </div>

      <div className="h-px bg-border-light mx-4 shrink-0" />

      {/* Navigation */}
      <nav className="flex-1 p-2 flex flex-col gap-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentPage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setCurrentPage(item.id)}
              className={`h-[38px] shrink-0 flex items-center gap-2.5 px-3 rounded-lg text-sm font-medium border-0 cursor-pointer text-left w-full transition-colors ${
                isActive
                  ? 'bg-accent text-white hover:bg-accent-hover'
                  : 'bg-transparent text-nav hover:bg-sidebar-hover hover:text-text-primary'
              }`}
            >
              <Icon size={18} weight={isActive ? 'fill' : 'regular'} className={isActive ? 'text-white' : 'text-text-muted'} />
              <span className="flex-1">{item.label}</span>
              {item.id === 'download' && activeTasks > 0 && (
                <span
                  className={`min-w-[18px] h-[18px] px-[5px] rounded-[9px] text-[11px] font-semibold flex items-center justify-center ${
                    isActive ? 'bg-white text-accent' : 'bg-accent text-white'
                  }`}
                >
                  {activeTasks}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Status */}
      <button
        type="button"
        onClick={() => setCurrentPage('settings')}
        title={environment?.ytdlp ?? '下载引擎缺失'}
        className="w-full px-5 py-3 border-t border-border-light bg-transparent hover:bg-sidebar-hover shrink-0 cursor-pointer text-left transition-colors"
      >
        <div className="flex items-center gap-2">
          <div
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              environment ? (engineOk ? 'bg-success' : 'bg-error') : 'bg-text-muted'
            }`}
          />
          <span className="text-[11px] text-text-muted truncate">
            {environment ? (engineOk ? `引擎 ${environment.version}` : '下载引擎缺失') : '检测引擎中…'}
          </span>
        </div>
      </button>
    </aside>
  );
}
