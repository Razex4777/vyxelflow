/**
 * Avatar components for user and assistant message bubbles.
 */

import { VYXEL_LOGO_URL } from './constants';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return (parts[0]?.[0] || '?').toUpperCase();
}

export const UserAvatar = ({ avatarUrl, name }: { avatarUrl?: string | null; name?: string | null }) => {
  if (avatarUrl) {
    return (
      <div className="flex-shrink-0 w-7 h-7 rounded-lg overflow-hidden bg-blue-600/20 border border-blue-500/25 mt-0.5">
        <img
          src={avatarUrl}
          alt={name || 'User'}
          className="w-full h-full object-cover"
          referrerPolicy="no-referrer"
          onError={(e) => {
            const target = e.currentTarget;
            target.style.display = 'none';
            const parent = target.parentElement;
            if (parent) {
              parent.classList.add('flex', 'items-center', 'justify-center');
              const span = document.createElement('span');
              span.className = 'text-[10px] font-semibold text-blue-400';
              span.textContent = getInitials(name || 'U');
              parent.appendChild(span);
            }
          }}
        />
      </div>
    );
  }

  return (
    <div className="flex-shrink-0 w-7 h-7 rounded-lg flex items-center justify-center mt-0.5 bg-blue-600/20 border border-blue-500/25">
      <span className="text-[10px] font-semibold text-blue-400">
        {getInitials(name || 'U')}
      </span>
    </div>
  );
};

export const AssistantAvatar = () => (
  <div className="flex-shrink-0 w-7 h-7 rounded-lg flex items-center justify-center mt-0.5 bg-white/[0.06] border border-white/[0.08] overflow-hidden">
    {VYXEL_LOGO_URL ? (
      <img
        src={VYXEL_LOGO_URL}
        alt="Vyxel"
        className="w-4 h-4 object-contain"
        loading="lazy"
      />
    ) : (
      <span className="text-[10px] font-bold text-zinc-400">AI</span>
    )}
  </div>
);
