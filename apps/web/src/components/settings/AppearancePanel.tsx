import { Monitor, Moon, Sun } from 'lucide-react';
import { useThemeStore, type ThemeMode } from '../../stores/theme-store';
import { cn } from '../../lib/cn';

const THEME_OPTIONS: { value: ThemeMode; label: string; description: string; icon: typeof Sun }[] = [
  { value: 'dark', label: '暗色主题', description: '近黑底色 + 霓虹故障色', icon: Moon },
  { value: 'light', label: '亮色主题', description: '暖白底色 + 高对比黑边框', icon: Sun },
  { value: 'system', label: '跟随系统', description: '随操作系统外观自动切换', icon: Monitor },
];

export function AppearancePanel() {
  const theme = useThemeStore((state) => state.theme);
  const setTheme = useThemeStore((state) => state.setTheme);
  const reduceMotion = useThemeStore((state) => state.reduceMotion);
  const setReduceMotion = useThemeStore((state) => state.setReduceMotion);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <div className="field-label mb-2">主题模式</div>
        <div className="grid gap-2 sm:grid-cols-3" role="group" aria-label="主题模式选择">
          {THEME_OPTIONS.map((option) => {
            const Icon = option.icon;
            const active = theme === option.value;
            return (
              <button
                key={option.value}
                type="button"
                className={cn('quick-link text-left', active && 'active')}
                style={
                  active
                    ? { borderColor: 'var(--border-strong)', boxShadow: '3px 3px 0 var(--accent)' }
                    : undefined
                }
                aria-pressed={active}
                onClick={() => setTheme(option.value)}
              >
                <Icon size={20} aria-hidden="true" />
                <span>
                  {option.label}
                  <small>{option.description}</small>
                </span>
              </button>
            );
          })}
        </div>
        <p className="field-hint mt-2 mb-0">
          主题偏好通过 Zustand persist 保存在本地浏览器；首次渲染前已应用主题，避免闪烁。
        </p>
      </div>

      <hr className="dashed-divider my-0" />

      <label className="checkbox-line items-start">
        <input
          type="checkbox"
          className="mt-1"
          checked={reduceMotion}
          onChange={(event) => setReduceMotion(event.target.checked)}
        />
        <span>
          <strong style={{ color: 'var(--text)' }}>减弱故障动效</strong>
          <span className="block field-hint">
            停止标题色差闪动、扫描线等装饰动效，保留按钮清晰的悬停与聚焦反馈。系统开启“减弱动态效果”时也会自动生效。
          </span>
        </span>
      </label>
    </div>
  );
}
