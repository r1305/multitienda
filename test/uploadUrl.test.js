const test = require('node:test');
const assert = require('node:assert');
const { uploadedFileUrl } = require('../src/helpers/uploadUrl');

test('uploadedFileUrl guarda URL absoluta con el host de APP_URL', async () => {
  process.env.APP_URL = 'https://prod.example.com';
  process.env.APP_BASE_PATH = '/multitienda';
  const cache = require('../src/helpers/cache');
  await cache.set('settings:appBaseUrl', null, 1).catch(() => {});
  assert.match(await uploadedFileUrl('a.png'), /^https:\/\/prod\.example\.com(\/multitienda)?\/uploads\/a\.png$/);
});
