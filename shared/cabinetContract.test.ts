import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CABINET_DESK_RETURN_URL,
  CABINET_PAPER_RETURN_URL,
  CABINET_RETURN_PARAM,
  CABINET_RETURN_VALUE,
  getCabinetFallbackUrl,
  isMainSitePathname,
  isMainSiteUrl,
  parseEntrySource,
} from './cabinetContract.ts';

describe('cabinetContract: constants, parseEntrySource & getCabinetFallbackUrl', () => {
  it('exposes canonical return-to-cabinet query and fallback URLs', () => {
    assert.equal(CABINET_RETURN_PARAM, 'return');
    assert.equal(CABINET_RETURN_VALUE, 'cabinet');
    assert.equal(CABINET_DESK_RETURN_URL, '/?return=cabinet');
    assert.equal(CABINET_PAPER_RETURN_URL, '/cabinet/');
  });

  it('parses only desk and paper entry sources and rejects arbitrary values', () => {
    assert.equal(parseEntrySource('desk'), 'desk');
    assert.equal(parseEntrySource('paper'), 'paper');
    assert.equal(parseEntrySource(null), null);
    assert.equal(parseEntrySource(undefined), null);
    assert.equal(parseEntrySource(''), null);
    assert.equal(parseEntrySource('DESK'), null);
    assert.equal(parseEntrySource('https://evil.example/'), null);
  });

  it('maps desk source to /?return=cabinet and paper/absent/invalid sources to /cabinet/', () => {
    assert.equal(getCabinetFallbackUrl('desk'), '/?return=cabinet');
    assert.equal(getCabinetFallbackUrl('paper'), '/cabinet/');
    assert.equal(getCabinetFallbackUrl(null), '/cabinet/');
    assert.equal(getCabinetFallbackUrl(undefined), '/cabinet/');
  });
});

describe('cabinetContract: isMainSitePathname whitelist', () => {
  it('accepts root, 1-segment sections, and 2-segment work/post routes with optional slash or /index.html', () => {
    for (const valid of [
      '/',
      '/index.html',
      '/INDEX.HTML',
      '/about',
      '/about/',
      '/about/index.html',
      '/online',
      '/online/',
      '/cabinet',
      '/cabinet/',
      '/cabinet/index.html',
      '/work',
      '/work/',
      '/works',
      '/works/',
      '/posts',
      '/posts/',
      '/posts/index.html',
      '/notes',
      '/notes/',
      '/work/rainy-soundscape-mixer',
      '/work/rainy-soundscape-mixer/',
      '/work/rainy-soundscape-mixer/index.html',
      '/works/rain-glass-sandbox/',
      '/posts/domain-and-caddy-self-hosting/',
      '/posts/domain-and-caddy-self-hosting/index.html',
      '/notes/building-3d-rainy-study-with-ai',
      '/posts/hello%20world/',
    ]) {
      assert.equal(isMainSitePathname(valid), true, `expected valid main-site pathname: ${valid}`);
    }
  });

  it('rejects /xinggui/, arbitrary future subsites, 3+ segments, malformed encoding, and non-whitelisted paths', () => {
    for (const invalid of [
      '',
      'about',
      'cabinet/',
      '//',
      '///',
      '//about/',
      '/about//',
      '/about/foo',
      '/cabinet/bar/',
      '/online/baz/index.html',
      '/posts/a/b',
      '/work/a/b/c/',
      '/posts/a/b/index.html',
      '/posts//slug/',
      '/posts/%E0%A4%A/',
      '/work/%ZZ',
      '/posts/./',
      '/posts/../',
      '/work/index.html/',
      '/xinggui',
      '/xinggui/',
      '/xinggui/index.html',
      '/xinggui/signal/',
      '/future-subsite/',
      '/future-subsite/page/',
      '/atlas/',
      '/404.html',
      '/foo-index.html',
    ]) {
      assert.equal(isMainSitePathname(invalid), false, `expected rejected pathname: ${invalid}`);
    }
  });
});

describe('cabinetContract: isMainSiteUrl origin & whitelist guard', () => {
  const ORIGIN = 'https://ljwen.com';

  it('accepts same-origin absolute and root-relative main-site URLs (including query and hash)', () => {
    for (const valid of [
      'https://ljwen.com/',
      'https://ljwen.com/index.html',
      'https://ljwen.com/?reading=1&doc=cabinet',
      'https://ljwen.com/cabinet/',
      'https://ljwen.com/cabinet/?ref=top#list',
      'https://ljwen.com/about/',
      'https://ljwen.com/posts/domain-and-caddy-self-hosting/#sec-1',
      'https://ljwen.com/work/rainy-soundscape-mixer/',
      '/',
      '/index.html',
      '/cabinet/',
      '/?reading=1',
      '/posts/building-3d-rainy-study-with-ai/',
    ]) {
      assert.equal(isMainSiteUrl(valid, ORIGIN), true, `expected valid main-site URL: ${valid}`);
    }
    assert.equal(
      isMainSiteUrl('http://127.0.0.1:4393/cabinet/', 'http://127.0.0.1:4393'),
      true,
    );
  });

  it('rejects subsites, 3+ segments, cross-origin, protocol-relative cross-origin, non-http(s), and malformed inputs', () => {
    for (const invalid of [
      null,
      undefined,
      '',
      '   ',
      'cabinet',
      'about/',
      'https://ljwen.com/xinggui/',
      'https://ljwen.com/xinggui/?from=paper',
      'https://ljwen.com/xinggui/index.html',
      '/xinggui/',
      '/xinggui/?target=mars-avg&from=desk#signal',
      'https://ljwen.com/future-subsite/',
      'https://ljwen.com/future-subsite/item/',
      'https://ljwen.com/posts/a/b/',
      'https://ljwen.com/about/extra/',
      'https://ljwen.com/posts/%E0%A4%A/',
      'https://ljwen.com/about/../xinggui/',
      'https://example.com/',
      'https://example.com/cabinet/',
      'http://ljwen.com/cabinet/',
      'https://ljwen.com:8443/cabinet/',
      '//example.com/',
      '//example.com/cabinet/',
      'javascript:alert(1)',
      'data:text/html,hi',
      'mailto:me@ljwen.com',
      'file:///cabinet/',
      'http://[::1',
      'https://',
    ]) {
      assert.equal(isMainSiteUrl(invalid, ORIGIN), false, `expected rejected URL: ${String(invalid)}`);
    }
    assert.equal(
      isMainSiteUrl('http://127.0.0.1:4394/cabinet/', 'http://127.0.0.1:4393'),
      false,
    );
    assert.equal(isMainSiteUrl('/cabinet/', ''), false);
    assert.equal(isMainSiteUrl('/cabinet/', 'null'), false);
    assert.equal(isMainSiteUrl('/cabinet/', 'file:///'), false);
  });
});
