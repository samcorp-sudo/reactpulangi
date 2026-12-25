import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

type FetchEventMock = {
  request: { method: string; mode: string; url: string };
  respondWith: (response: Promise<Response>) => void;
  waitUntil: (promise: Promise<unknown>) => void;
};

test('does not intercept same-origin API requests', async () => {
  let fetchHandler: ((event: FetchEventMock) => void) | undefined;
  const worker = {
    addEventListener(
      type: string,
      listener: (event: FetchEventMock) => void,
    ) {
      if (type === 'fetch') fetchHandler = listener;
    },
    location: { origin: 'https://reactpulangi.test' },
  };
  const source = await readFile(
    new URL('../public/sw.js', import.meta.url),
    'utf8',
  );
  runInNewContext(source, {
    self: worker,
    URL,
    caches: {},
    fetch: async () => new Response(),
    console,
  });

  let intercepted = false;
  fetchHandler?.({
    request: {
      method: 'GET',
      mode: 'cors',
      url: 'https://reactpulangi.test/api/announcements',
    },
    respondWith: () => {
      intercepted = true;
    },
    waitUntil: () => {},
  });

  assert.equal(intercepted, false);
});

test('clones asset responses before asynchronous cache writes', async () => {
  let fetchHandler: ((event: FetchEventMock) => void) | undefined;
  let resolveCacheOpen!: (cache: {
    put: (request: FetchEventMock['request'], response: Response) => Promise<void>;
  }) => void;
  let cachedBody = '';
  let responsePromise: Promise<Response> | undefined;
  const pending: Promise<unknown>[] = [];
  const cacheOpen = new Promise<{
    put: (request: FetchEventMock['request'], response: Response) => Promise<void>;
  }>((resolve) => {
    resolveCacheOpen = resolve;
  });
  const worker = {
    addEventListener(
      type: string,
      listener: (event: FetchEventMock) => void,
    ) {
      if (type === 'fetch') fetchHandler = listener;
    },
    location: { origin: 'https://reactpulangi.test' },
  };
  const source = await readFile(
    new URL('../public/sw.js', import.meta.url),
    'utf8',
  );
  runInNewContext(source, {
    self: worker,
    URL,
    Response,
    caches: {
      match: async () => undefined,
      open: () => cacheOpen,
    },
    fetch: async () => new Response('asset content'),
    console,
  });

  fetchHandler?.({
    request: {
      method: 'GET',
      mode: 'no-cors',
      url: 'https://reactpulangi.test/assets/member.js',
    },
    respondWith: (response) => {
      responsePromise = response;
    },
    waitUntil: (promise) => pending.push(promise),
  });

  assert.ok(responsePromise);
  const response = await responsePromise;
  assert.equal(await response.text(), 'asset content');
  resolveCacheOpen({
    async put(_request, cacheResponse) {
      cachedBody = await cacheResponse.text();
    },
  });
  await Promise.all(pending);
  assert.equal(cachedBody, 'asset content');
});
