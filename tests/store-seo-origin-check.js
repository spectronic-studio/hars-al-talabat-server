'use strict';

const assert = require('node:assert/strict');

const originalHaresOrigin = process.env.HARES_PUBLIC_ORIGIN;
const originalRenderOrigin = process.env.RENDER_EXTERNAL_URL;

try {
  process.env.HARES_PUBLIC_ORIGIN = 'https://public.example/';
  process.env.RENDER_EXTERNAL_URL = 'https://service.onrender.com/';
  let seo = require('../store-seo');
  assert.equal(seo.origin(), 'https://public.example');
  assert.equal(seo.absolute('/s/demo'), 'https://public.example/s/demo');

  delete process.env.HARES_PUBLIC_ORIGIN;
  delete require.cache[require.resolve('../store-seo')];
  seo = require('../store-seo');
  assert.equal(seo.origin(), 'https://service.onrender.com');
  assert.equal(seo.absolute('/s/demo'), 'https://service.onrender.com/s/demo');

  process.env.HARES_PUBLIC_ORIGIN = 'not a URL';
  delete require.cache[require.resolve('../store-seo')];
  seo = require('../store-seo');
  assert.equal(seo.origin(), 'https://service.onrender.com');

  console.log('PASS store SEO origin configuration and Render fallback');
} finally {
  if (originalHaresOrigin === undefined) delete process.env.HARES_PUBLIC_ORIGIN;
  else process.env.HARES_PUBLIC_ORIGIN = originalHaresOrigin;
  if (originalRenderOrigin === undefined) delete process.env.RENDER_EXTERNAL_URL;
  else process.env.RENDER_EXTERNAL_URL = originalRenderOrigin;
}
