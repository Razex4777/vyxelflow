/**
 * FilePreview — Thumbnail grid for uploaded files
 *
 * Displays file previews before sending: image thumbnails,
 * video icons, document icons. Supports removal.
 */

import { motion, AnimatePresence } from 'framer-motion';
import { X, FileText, Film, ImageIcon } from 'lucide-react';
import type { UploadedFile } from '../types';
import { cn } from '../../../../utils/cn';

interface FilePreviewProps {
  files: UploadedFile[];
  onRemove: (fileId: string) => void;
  isProcessing?: boolean;
}

const TYPE_ICONS = {
  image: ImageIcon,
  video: Film,
  document: FileText,
} as const;

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

export const FilePreview = ({ files, onRemove, isProcessing }: FilePreviewProps) => {
  if (files.length === 0) return null;

  return (
    <div className="px-4 pb-2">
      <div className="flex gap-2 flex-wrap">
        <AnimatePresence mode="popLayout">
          {files.map((file) => {
            const Icon = TYPE_ICONS[file.type];
            const hasPreview = file.type === 'image' && file.previewUrl;

            return (
              <motion.div
                key={file.id}
                layout
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                transition={{ duration: 0.15 }}
                className={cn(
                  'relative group rounded-lg overflow-hidden border border-white/[0.08]',
                  'bg-white/[0.04] flex-shrink-0',
                  hasPreview ? 'w-16 h-16' : 'h-10 px-3 flex items-center gap-2'
                )}
              >
                {/* Image thumbnail */}
                {hasPreview ? (
                  <img
                    src={file.previewUrl}
                    alt={file.file.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <>
                    <Icon className="w-3.5 h-3.5 text-zinc-400 flex-shrink-0" />
                    <span className="text-[11px] text-zinc-400 truncate max-w-[100px]">
                      {file.file.name}
                    </span>
                    <span className="text-[10px] text-zinc-600 flex-shrink-0">
                      {formatFileSize(file.file.size)}
                    </span>
                  </>
                )}

                {/* Remove button */}
                <button
                  type="button"
                  onClick={() => onRemove(file.id)}
                  disabled={isProcessing}
                  className={cn(
                    'absolute top-0.5 right-0.5 w-4 h-4 rounded-full',
                    'bg-black/60 flex items-center justify-center',
                    'opacity-0 group-hover:opacity-100 transition-opacity',
                    'hover:bg-red-600/80 disabled:cursor-not-allowed'
                  )}
                  aria-label={`Remove ${file.file.name}`}
                >
                  <X className="w-2.5 h-2.5 text-white" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
};
