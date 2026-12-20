import test from 'node:test';
import assert from 'node:assert/strict';
import { detectInAppBrowser } from './browser';

test('detectInAppBrowser identifies Instagram, TikTok, Facebook, and LINE webviews', () => {
  assert.deepEqual(
    detectInAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Instagram 310.0.0'),
    { isInAppBrowser: true, appName: 'Instagram' }
  );
  assert.deepEqual(
    detectInAppBrowser('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 BytedanceWebview/d8a21c6'),
    { isInAppBrowser: true, appName: 'TikTok' }
  );
  assert.deepEqual(
    detectInAppBrowser('Mozilla/5.0 (iPhone) musical_ly_32.1.0 Mobile'),
    { isInAppBrowser: true, appName: 'TikTok' }
  );
  assert.deepEqual(
    detectInAppBrowser('Mozilla/5.0 (iPhone) FBAN/FBIOS;FBAV/450.0.0'),
    { isInAppBrowser: true, appName: 'Facebook' }
  );
  assert.deepEqual(
    detectInAppBrowser('Mozilla/5.0 (iPhone) Line/14.2.0 Mobile'),
    { isInAppBrowser: true, appName: 'LINE' }
  );
});

test('detectInAppBrowser returns false for normal Chrome and Safari browsers', () => {
  assert.deepEqual(
    detectInAppBrowser(
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0.0.0 Mobile Safari/537.36'
    ),
    { isInAppBrowser: false, appName: null }
  );
  assert.deepEqual(
    detectInAppBrowser(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Version/17.4 Mobile/15E148 Safari/604.1'
    ),
    { isInAppBrowser: false, appName: null }
  );
});
