import {
  Activity,
  Eye,
  History,
  Home,
  MessageSquareText,
  Mic,
  Settings,
  Terminal,
} from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import type { NavSection } from '../../types/friday';
import { FRIDAY_TOKENS } from '../../styles/tokens';

interface SidebarProps {
  active: NavSection;
  onSelect: (section: NavSection) => void;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: typeof Home;
}> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'command', label: 'Command', icon: Terminal },
  { id: 'voice', label: 'Voice', icon: Mic },
  { id: 'vision', label: 'Vision', icon: Eye },
  { id: 'chat', label: 'Chat Log', icon: MessageSquareText },
  { id: 'history', label: 'App History', icon: History },
  { id: 'system', label: 'System', icon: Activity },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const Sidebar = ({ active, onSelect }: SidebarProps) => {
  const prefersReduced = useReducedMotion();

  return (
    <motion.aside
      initial={
        prefersReduced
          ? { opacity: 1 }
          : { opacity: 0, x: -20, filter: 'blur(8px)' }
      }
      animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
      transition={{ duration: 0.55, delay: 0.15, ease: FRIDAY_TOKENS.motion.easeSmooth }}
      className="group/sidebar relative z-30 hidden md:flex flex-col justify-between py-5 px-3 w-[76px] hover:w-[216px] transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] rounded-[26px] bg-white/[0.04] backdrop-blur-[24px] border border-[rgba(255,200,120,0.12)] shadow-[inset_0_1px_0_rgba(255,226,168,0.08),0_20px_50px_rgba(0,0,0,0.5)] overflow-hidden shrink-0"
      aria-label="Primary Navigation"
    >
      {/* Brand mark */}
      <div className="flex items-center gap-3.5 px-2.5 pb-4 border-b border-[rgba(255,200,120,0.1)]">
        <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#FFE2A8]/25 to-[#FFB020]/10 border border-[#FFB020]/40 shadow-[0_0_16px_rgba(255,176,32,0.22)]">
          <span className="h-2.5 w-2.5 rounded-full bg-[#FFB020] shadow-[0_0_10px_#FFB020]" />
        </div>
        <div className="opacity-0 group-hover/sidebar:opacity-100 transition-opacity duration-200 whitespace-nowrap overflow-hidden">
          <p className="font-display text-sm font-semibold tracking-[0.18em] text-[#F4EFE6]">
            FRIDAY
          </p>
          <p className="font-mono-tech text-[10px] text-[#8C867A]">OS // v2.6</p>
        </div>
      </div>

      {/* Navigation links */}
      <nav className="flex-1 flex flex-col gap-1.5 my-4">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = active === item.id;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className={`relative flex items-center gap-3.5 rounded-2xl px-3 py-2.5 text-left transition-colors duration-200 cursor-pointer ${
                isActive
                  ? 'text-[#07080A]'
                  : 'text-[#8C867A] hover:text-[#F4EFE6] hover:bg-white/[0.04]'
              }`}
              title={item.label}
            >
              {isActive && (
                <motion.div
                  layoutId="sidebar-active-pill"
                  transition={FRIDAY_TOKENS.motion.springSnappy}
                  className="absolute inset-0 rounded-2xl bg-gradient-to-r from-[#FFB020] to-[#FFE2A8] shadow-[0_0_24px_rgba(255,176,32,0.45)]"
                />
              )}

              <Icon
                size={18}
                strokeWidth={isActive ? 2.2 : 1.75}
                className="relative z-10 shrink-0"
              />
              <span
                className={`relative z-10 text-sm font-medium whitespace-nowrap opacity-0 group-hover/sidebar:opacity-100 transition-opacity duration-200 ${
                  isActive ? 'text-[#07080A] font-semibold' : ''
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Bottom minimal version stamp */}
      <div className="px-3 pt-3 border-t border-[rgba(255,200,120,0.08)] flex items-center gap-3 overflow-hidden">
        <span className="h-2 w-2 shrink-0 rounded-full bg-[#FFB020]/80 shadow-[0_0_8px_#FFB020]" />
        <span className="font-mono-tech text-[10px] tracking-wider text-[#8C867A] whitespace-nowrap opacity-0 group-hover/sidebar:opacity-100 transition-opacity duration-200">
          WINDOWS + VISION
        </span>
      </div>
    </motion.aside>
  );
};
