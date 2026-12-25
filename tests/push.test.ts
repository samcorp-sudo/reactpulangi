import assert from 'node:assert/strict';
import test from 'node:test';
import { isAllowedPushEndpoint } from '../src/server/push.ts';

test('accepts the supported browser push service endpoints', () => {
  assert.equal(
    isAllowedPushEndpoint('https://fcm.googleapis.com/fcm/send/token'),
    true,
  );
  assert.equal(
    isAllowedPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/token'),
    true,
  );
  assert.equal(isAllowedPushEndpoint('https://web.push.apple.com/token'), true);
  assert.equal(
    isAllowedPushEndpoint('https://wns2.notify.windows.com/w/?token=abc'),
    true,
  );
});

test('rejects arbitrary hosts and insecure endpoints', () => {
  assert.equal(isAllowedPushEndpoint('https://example.com/endpoint'), false);
  assert.equal(isAllowedPushEndpoint('http://fcm.googleapis.com/endpoint'), false);
  assert.equal(isAllowedPushEndpoint('https://127.0.0.1/endpoint'), false);
});
