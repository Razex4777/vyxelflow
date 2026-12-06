/**
 * useFileUpload — File picker, drag-and-drop, validation, and base64 conversion
 *
 * Handles multimodal file uploads for the AI agent panel.
 * Validates type/size, generates previews, converts to base64 for Gemini inlineData.
 */

import { useState, useCallback, useRef } from 'react';
import type { UploadedFile, UploadFileType } from '../types';
import { FILE_UPLOAD_CONFIG } from '../types';

interface UseFileUploadReturn {
  files: UploadedFile[];
  /** Add files from a file input or drop event */
  addFiles: (fileList: FileList | File[]) => void;
  /** Remove a single file by id */
  removeFile: (fileId: string) => void;
  /** Clear all files */
  clearFiles: () => void;
  /** Whether files are being processed (base64 conversion) */
  isProcessing: boolean;
  /** Error message from last validation failure */
  error: string | null;
  /** Open the native file picker */
  openFilePicker: () => void;
  /** Ref for the hidden file input */
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  /** Drag event handlers for drop zone */
  dragHandlers: {
    onDragOver: (e: React.DragEvent) => void;
    onDragLeave: (e: React.DragEvent) => void;
    onDrop: (e: React.DragEvent) => void;
  };
  /** Whether something is being dragged over the drop zone */
  isDragOver: boolean;
}

function detectFileType(file: File): UploadFileType {
  if (file.type.startsWith('image/')) return 'image';
  if (file.type.startsWith('video/')) return 'video';
  return 'document';
}

function isAcceptedType(file: File): boolean {
  const { acceptedTypes } = FILE_UPLOAD_CONFIG;
  return acceptedTypes.some((pattern) => {
    if (pattern.endsWith('/*')) {
      const prefix = pattern.replace('/*', '/');
      return file.type.startsWith(prefix);
    }
    return file.type === pattern;
  });
}

async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      // Strip the data URL prefix (e.g., "data:image/png;base64,")
      const base64 = result.split(',')[1] || result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

function createPreviewUrl(file: File): string {
  if (file.type.startsWith('image/') || file.type.startsWith('video/')) {
    return URL.createObjectURL(file);
  }
  // For documents, return empty — UI will show a file icon
  return '';
}

export function useFileUpload(): UseFileUploadReturn {
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const addFiles = useCallback(async (fileList: FileList | File[]) => {
    setError(null);
    const incoming = Array.from(fileList);

    // Validate total count
    const totalAfter = files.length + incoming.length;
    if (totalAfter > FILE_UPLOAD_CONFIG.maxFilesPerMessage) {
      setError(`Max ${FILE_UPLOAD_CONFIG.maxFilesPerMessage} files per message`);
      return;
    }

    // Validate each file
    const validFiles: File[] = [];
    const errors: string[] = [];
    for (const file of incoming) {
      if (!isAcceptedType(file)) {
        errors.push(`Unsupported file type: ${file.type || file.name}`);
        continue;
      }
      if (file.size > FILE_UPLOAD_CONFIG.maxFileSize) {
        const maxMB = FILE_UPLOAD_CONFIG.maxFileSize / (1024 * 1024);
        errors.push(`File too large: ${file.name} (max ${maxMB}MB)`);
        continue;
      }
      validFiles.push(file);
    }

    if (errors.length > 0) {
      setError(errors.join(', '));
    }

    if (validFiles.length === 0) return;

    setIsProcessing(true);
    try {
      const processed: UploadedFile[] = await Promise.all(
        validFiles.map(async (file) => {
          const base64 = await fileToBase64(file);
          return {
            id: `file_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            file,
            type: detectFileType(file),
            previewUrl: createPreviewUrl(file),
            base64,
            mimeType: file.type,
          };
        })
      );
      setFiles((prev) => [...prev, ...processed]);
    } catch {
      setError('Failed to process files');
    } finally {
      setIsProcessing(false);
    }
  }, [files.length]);

  const removeFile = useCallback((fileId: string) => {
    setFiles((prev) => {
      const removed = prev.find((f) => f.id === fileId);
      if (removed?.previewUrl) URL.revokeObjectURL(removed.previewUrl);
      return prev.filter((f) => f.id !== fileId);
    });
    setError(null);
  }, []);

  const clearFiles = useCallback(() => {
    setFiles((prev) => {
      prev.forEach((f) => {
        if (f.previewUrl) URL.revokeObjectURL(f.previewUrl);
      });
      return [];
    });
    setError(null);
  }, []);

  const openFilePicker = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  // Drag-and-drop handlers
  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  }, []);

  const onDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  }, []);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    if (e.dataTransfer.files.length > 0) {
      addFiles(e.dataTransfer.files);
    }
  }, [addFiles]);

  return {
    files,
    addFiles,
    removeFile,
    clearFiles,
    isProcessing,
    error,
    openFilePicker,
    fileInputRef,
    dragHandlers: { onDragOver, onDragLeave, onDrop },
    isDragOver,
  };
}
