import { Bot } from 'lucide-react';
import { cn } from '../../../../../utils/cn';
import { PageSelector, type FacebookPage } from './PageSelector';

interface HeaderProps {
  pages: FacebookPage[];
  selectedPageId: string | null;
  onSelectPage: (pageId: string) => void;
}

export const Header = ({ pages, selectedPageId, onSelectPage }: HeaderProps) => {
  return (
    <div className={cn(
      "rounded-xl p-4 sm:p-5",
      "bg-[#0f0f11]/95 border border-white/[0.06]"
    )}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {/* Left side */}
        <div className="flex items-center gap-3">
          <div className={cn(
            "p-2 rounded-lg",
            "bg-purple-500/10 border border-purple-500/20"
          )}>
            <Bot className="w-5 h-5 text-purple-500" />
          </div>
          <div>
            <h1 className={cn("text-lg font-bold", "text-white")}>
              إعدادات البوت
            </h1>
            <p className={cn("text-xs", "text-zinc-500")}>
              خصص سلوك البوت لكل صفحة
            </p>
          </div>
        </div>

        {/* Right side - Page selector */}
        <PageSelector
          pages={pages}
          selectedPageId={selectedPageId}
          onSelectPage={onSelectPage}
        />
      </div>
    </div>
  );
};
