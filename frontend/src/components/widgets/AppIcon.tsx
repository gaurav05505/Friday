import {
  Calculator,
  Code2,
  Compass,
  FileText,
  FolderGit2,
  FolderOpen,
  Globe,
  Music,
  NotebookPen,
  Play,
  Search,
  Terminal,
} from 'lucide-react';
import type { AppIconKey } from '../../types/friday';

export const AppIcon = ({
  iconKey,
  size = 16,
}: {
  iconKey: AppIconKey;
  size?: number;
}) => {
  switch (iconKey) {
    case 'youtube':
      return <Play size={size} className="text-[#FF4D2E]" />;
    case 'spotify':
      return <Music size={size} className="text-[#FFB020]" />;
    case 'vscode':
      return <Code2 size={size} className="text-[#FFE2A8]" />;
    case 'chrome':
      return <Compass size={size} className="text-[#FFB020]" />;
    case 'notepad':
      return <FileText size={size} className="text-[#FFE2A8]" />;
    case 'calculator':
      return <Calculator size={size} className="text-[#FFB020]" />;
    case 'explorer':
      return <FolderOpen size={size} className="text-[#FFE2A8]" />;
    case 'github':
      return <FolderGit2 size={size} className="text-[#F4EFE6]" />;
    case 'terminal':
      return <Terminal size={size} className="text-[#FFB020]" />;
    case 'notion':
      return <NotebookPen size={size} className="text-[#FFE2A8]" />;
    case 'search':
      return <Search size={size} className="text-[#FFB020]" />;
    default:
      return <Globe size={size} className="text-[#FFE2A8]" />;
  }
};
