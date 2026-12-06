import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Bell, ArrowRight, X, Volume2 } from 'lucide-react';
import { Card } from '../../../../../global/components/ui';
import { getNotificationIcon } from '../../../Notifications/constants';
import { useNotifications } from '../../../../../hooks/useNotifications';
import type { NotificationType, NotificationCategory } from '../../../../../supabase/types/notifications.types';

const MAX_DISPLAY = 5;

function formatTimeAgo(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString();
}

const itemVariants = {
  hidden: { opacity: 0, x: -16, scale: 0.97 },
  show: (i: number) => ({
    opacity: 1, x: 0, scale: 1,
    transition: { delay: 0.06 * i, duration: 0.35, ease: [0.25, 0.46, 0.45, 0.94] }
  }),
  exit: { opacity: 0, x: 16, scale: 0.95, transition: { duration: 0.2 } }
};

export const RecentNotifications = () => {
  const {
    notifications: allNotifications,
    isLoading,
    unreadCount,
    markAsRead,
    dismiss,
    setIsOpen,
  } = useNotifications();


  const displayNotifications = allNotifications.slice(0, MAX_DISPLAY);

  const handleDismiss = async (id: string) => {
    await dismiss(id);
  };

  const handleMarkRead = async (notif: typeof displayNotifications[0]) => {
    if (!notif.is_read) {
      await markAsRead(notif.id);
    }
    if (notif.action_url) {
      window.location.href = notif.action_url;
    }
  };

  const handleViewAll = () => {
    setIsOpen(true);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.3 }}
    >
      <Card className="p-5 sm:p-6 bg-[#1a1b23] border-[#c5f04a]/[0.06] shadow-[0_2px_20px_-4px_rgba(197,240,74,0.08)]">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="relative">
              <div className="p-1.5 bg-[#c5f04a]/10 rounded-lg">
                <Bell className="w-4 h-4 text-[#c5f04a]" />
              </div>
              {unreadCount > 0 && (
                <motion.span
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#c5f04a] text-[#0a0b0d] text-[9px] font-extrabold flex items-center justify-center"
                >
                  {unreadCount}
                </motion.span>
              )}
            </div>
            <h3 className="text-base font-bold text-white">Notifications</h3>
            <span className="flex items-center gap-1 text-[10px] font-semibold text-emerald-400">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-50" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              Live
            </span>
          </div>

          <button
            onClick={handleViewAll}
            className="flex items-center gap-1 text-xs font-semibold text-[#c5f04a] hover:text-[#d4ff5a] transition-colors"
          >
            View all
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Notification list */}
        <div className="space-y-1">
          {isLoading ? (
            Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 p-3 rounded-xl">
                <div className="w-8 h-8 rounded-full bg-white/[0.04] animate-pulse flex-shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 bg-white/[0.04] rounded animate-pulse w-3/4" />
                  <div className="h-2.5 bg-white/[0.04] rounded animate-pulse w-1/2" />
                </div>
              </div>
            ))
          ) : displayNotifications.length === 0 ? (
            <div className="flex flex-col items-center py-8 text-center">
              <div className="p-3 bg-white/[0.04] rounded-full mb-3">
                <Volume2 className="w-5 h-5 text-neutral-600" />
              </div>
              <p className="text-sm text-neutral-500 font-medium">All caught up!</p>
              <p className="text-xs text-neutral-600 mt-0.5">No new notifications</p>
            </div>
          ) : (
            <AnimatePresence mode="popLayout">
              {displayNotifications.map((notif, i) => {
                const iconConfig = getNotificationIcon(
                  notif.type as NotificationType,
                  notif.category as NotificationCategory
                );
                const Icon = iconConfig.icon;

                return (
                  <motion.div
                    key={notif.id}
                    custom={i}
                    variants={itemVariants}
                    initial="hidden"
                    animate="show"
                    exit="exit"
                    layout
                    onClick={() => handleMarkRead(notif)}
                    className={`flex items-start gap-3 p-3 rounded-xl cursor-pointer group transition-all duration-200 relative ${
                      notif.is_read
                        ? 'hover:bg-white/[0.02]'
                        : 'bg-white/[0.02] hover:bg-white/[0.04]'
                    }`}
                  >
                    <div className={`w-8 h-8 rounded-full ${iconConfig.bgColor} flex items-center justify-center flex-shrink-0 mt-0.5`}>
                      <Icon className={`w-4 h-4 ${iconConfig.color}`} />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h4 className={`text-sm font-semibold truncate ${notif.is_read ? 'text-neutral-400' : 'text-white'}`}>
                          {notif.title}
                        </h4>
                        {!notif.is_read && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[#c5f04a] flex-shrink-0" />
                        )}
                      </div>
                      <p className="text-xs text-neutral-500 truncate mt-0.5">
                        {notif.body}
                      </p>
                      <span className="text-[10px] text-neutral-600 mt-1 block">
                        {formatTimeAgo(notif.created_at)}
                      </span>
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDismiss(notif.id);
                      }}
                      className="p-1 rounded-lg text-neutral-600 hover:text-neutral-300 hover:bg-white/[0.06] sm:opacity-0 sm:group-hover:opacity-100 transition-all flex-shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          )}
        </div>
      </Card>
    </motion.div>
  );
};
