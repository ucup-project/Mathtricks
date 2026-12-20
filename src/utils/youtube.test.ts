import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractYoutubeId,
  formatVideoTime,
  getYoutubeCustomEmbedUrl,
  getYoutubeEmbedUrl,
  getYoutubeThumbnailUrl,
  isValidYoutubeUrl,
} from './youtube';

test('extractYoutubeId handles standard watch, short, shorts, embed, and mobile URLs', () => {
  assert.equal(extractYoutubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractYoutubeId('https://youtu.be/M7lc1UVf-VE?t=42'), 'M7lc1UVf-VE');
  assert.equal(extractYoutubeId('https://www.youtube.com/shorts/aqz-KE-bpKQ'), 'aqz-KE-bpKQ');
  assert.equal(extractYoutubeId('https://www.youtube.com/embed/jNQXAC9IVRw?rel=0'), 'jNQXAC9IVRw');
  assert.equal(extractYoutubeId('https://m.youtube.com/watch?v=9bZkp7q19f0&feature=share'), '9bZkp7q19f0');
  assert.equal(extractYoutubeId('youtu.be/M7lc1UVf-VE'), 'M7lc1UVf-VE');
});

test('extractYoutubeId rejects invalid URLs and unsafe schemes', () => {
  assert.equal(extractYoutubeId(''), null);
  assert.equal(extractYoutubeId('javascript:alert(1)'), null);
  assert.equal(extractYoutubeId('https://evil.com/watch?v=dQw4w9WgXcQ'), null);
  assert.equal(extractYoutubeId('https://www.youtube.com/watch?v=short'), null);
  assert.equal(extractYoutubeId('data:text/html,<script>alert(1)</script>'), null);
});

test('getYoutubeEmbedUrl and getYoutubeThumbnailUrl build safe URLs', () => {
  assert.equal(
    getYoutubeEmbedUrl('https://youtu.be/M7lc1UVf-VE'),
    'https://www.youtube.com/embed/M7lc1UVf-VE?rel=0&modestbranding=1'
  );
  assert.equal(
    getYoutubeThumbnailUrl('https://youtu.be/M7lc1UVf-VE'),
    'https://img.youtube.com/vi/M7lc1UVf-VE/hqdefault.jpg'
  );
  assert.equal(isValidYoutubeUrl('https://www.youtube.com/watch?v=M7lc1UVf-VE'), true);
  assert.equal(isValidYoutubeUrl('https://vimeo.com/123456'), false);
});

test('getYoutubeCustomEmbedUrl disables native controls and enables JS API safely', () => {
  const url = getYoutubeCustomEmbedUrl('https://youtu.be/M7lc1UVf-VE', 'https://trikmatematika.id');
  assert.ok(url);
  const parsed = new URL(url);
  assert.equal(parsed.origin, 'https://www.youtube.com');
  assert.equal(parsed.pathname, '/embed/M7lc1UVf-VE');
  assert.equal(parsed.searchParams.get('controls'), '0');
  assert.equal(parsed.searchParams.get('fs'), '0');
  assert.equal(parsed.searchParams.get('disablekb'), '1');
  assert.equal(parsed.searchParams.get('enablejsapi'), '1');
  assert.equal(parsed.searchParams.get('origin'), 'https://trikmatematika.id');
  assert.equal(getYoutubeCustomEmbedUrl('javascript:alert(1)'), null);
});

test('formatVideoTime formats seconds accurately', () => {
  assert.equal(formatVideoTime(0), '00:00');
  assert.equal(formatVideoTime(-5), '00:00');
  assert.equal(formatVideoTime(Number.NaN), '00:00');
  assert.equal(formatVideoTime(65), '01:05');
  assert.equal(formatVideoTime(3665), '1:01:05');
});
