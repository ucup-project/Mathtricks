export type InAppBrowserName = 'Instagram' | 'TikTok' | 'Facebook' | 'LINE' | null;

export interface InAppBrowserInfo {
  isInAppBrowser: boolean;
  appName: InAppBrowserName;
}

/**
 * Detects restricted social media In-App Browsers (WebViews) where Google OAuth
 * is blocked with "403: disallowed_useragent".
 */
export function detectInAppBrowser(userAgent?: string): InAppBrowserInfo {
  const ua =
    userAgent !== undefined
      ? userAgent
      : typeof navigator !== 'undefined'
        ? navigator.userAgent || ''
        : '';

  if (!ua) {
    return { isInAppBrowser: false, appName: null };
  }

  if (/Instagram/i.test(ua)) {
    return { isInAppBrowser: true, appName: 'Instagram' };
  }
  if (/TikTok|musical_ly|BytedanceWebview|ByteLocale|TTWebView/i.test(ua)) {
    return { isInAppBrowser: true, appName: 'TikTok' };
  }
  if (/FBAN|FBAV|FB_IAB/i.test(ua)) {
    return { isInAppBrowser: true, appName: 'Facebook' };
  }
  if (/\bLine\//i.test(ua)) {
    return { isInAppBrowser: true, appName: 'LINE' };
  }

  return { isInAppBrowser: false, appName: null };
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    if (typeof document === 'undefined') return false;
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand('copy');
    document.body.removeChild(textarea);
    return copied;
  } catch {
    return false;
  }
}
