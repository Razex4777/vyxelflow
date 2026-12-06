// Global state to prevent duplicate SDK loading
declare global {
  interface Window {
    _fbSdkLoading?: boolean;
    _fbSdkCallbacks?: Array<(err?: Error) => void>;
  }
}

export const mountFacebookSdk = (
  appId: string,
  onLoaded: (err?: Error) => void,
  version: string = 'v25.0'
) => {
  // If SDK already loaded, call callback immediately (success — no error)
  if (window.FB && typeof window.FB.init === 'function') {
    onLoaded();
    return () => { };
  }

  // Initialize global state if not present
  if (!window._fbSdkCallbacks) {
    window._fbSdkCallbacks = [];
  }

  // Add callback to queue
  window._fbSdkCallbacks.push(onLoaded);

  // If already loading, just wait for callbacks to be drained
  if (window._fbSdkLoading) {
    return () => {
      const index = window._fbSdkCallbacks?.indexOf(onLoaded) ?? -1;
      if (index > -1) {
        window._fbSdkCallbacks?.splice(index, 1);
      }
    };
  }

  // Mark as loading
  window._fbSdkLoading = true;

  // Set up fbAsyncInit once to drain all callbacks on success (no error arg)
  window.fbAsyncInit = function () {
    window.FB.init({
      appId,
      cookie: true,
      xfbml: true,
      version,
    });

    const callbacks = window._fbSdkCallbacks || [];
    window._fbSdkCallbacks = [];
    for (const cb of callbacks) {
      try {
        cb();
      } catch (err) {
        console.error('[FB SDK] Callback execution failed:', err instanceof Error ? err.message : err);
      }
    }

    window._fbSdkLoading = false;
  };

  // Shared failure handler — flushes queued callbacks WITH an Error and resets state
  const handleScriptFailure = () => {
    console.error('[FB SDK] Script failed to load');
    window._fbSdkLoading = false;

    // Mark the script element so future callers detect the failure instantly
    const scriptEl = document.getElementById('facebook-jssdk');
    if (scriptEl) {
      (scriptEl as HTMLScriptElement).dataset.loadFailed = 'true';
    }

    const loadError = new Error('Facebook SDK script failed to load');
    const callbacks = window._fbSdkCallbacks || [];
    window._fbSdkCallbacks = [];
    for (const cb of callbacks) {
      try {
        cb(loadError);
      } catch (err) {
        console.error('[FB SDK] Callback execution during error flush failed:', err instanceof Error ? err.message : err);
      }
    }
  };

  // Check if script tag already exists in the DOM
  const existingScript = document.getElementById('facebook-jssdk');

  if (!existingScript) {
    // Create and inject the script tag
    const script = document.createElement('script');
    script.id = 'facebook-jssdk';
    script.src = 'https://connect.facebook.net/en_US/sdk.js';
    script.async = true;
    script.defer = true;
    script.onerror = handleScriptFailure;
    document.body.appendChild(script);
  } else if (!window.FB) {
    const scriptEl = existingScript as HTMLScriptElement;

    if (scriptEl.dataset.loadFailed === 'true') {
      // Script already failed before this caller mounted — fail immediately
      handleScriptFailure();
    } else {
      // Script may still be loading — attach onerror for the in-flight case
      scriptEl.onerror = scriptEl.onerror || handleScriptFailure;

      // Timeout fallback: if neither fbAsyncInit nor onerror fires within 10s,
      // assume the script silently failed (e.g. blocked by ad-blocker)
      setTimeout(() => {
        if (!window.FB && window._fbSdkLoading) {
          handleScriptFailure();
        }
      }, 10_000);
    }
  }

  return () => {
    const index = window._fbSdkCallbacks?.indexOf(onLoaded) ?? -1;
    if (index > -1) {
      window._fbSdkCallbacks?.splice(index, 1);
    }
  };
};
