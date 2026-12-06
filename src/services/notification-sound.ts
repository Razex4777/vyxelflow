/**
 * Notification Sound Manager
 * Handles playing notification sounds with fallback and throttling
 */

let audioInstance: HTMLAudioElement | null = null;
let lastPlayTime = 0;
const THROTTLE_MS = 3000;

export const notificationSound = {
  play(): void {
    const now = Date.now();
    if (now - lastPlayTime < THROTTLE_MS) {
      return;
    }
    lastPlayTime = now;

    if (!audioInstance) {
      audioInstance = new Audio();
    }

    const playSound = (src: string) => {
      audioInstance!.src = src;
      audioInstance!.volume = 0.5;
      audioInstance!.play().catch(() => { });
    };

    // Register error handler BEFORE play to catch format-not-supported
    audioInstance.onerror = () => {
      audioInstance!.onerror = null; // Prevent infinite loop
      playSound('/assets/sounds/notification.mp3');
    };

    playSound('/assets/sounds/notification.ogg');
  },

  preload(): void {
    if (!audioInstance) {
      audioInstance = new Audio();
    }
    audioInstance.src = '/assets/sounds/notification.ogg';
    audioInstance.preload = 'auto';
  },
};
