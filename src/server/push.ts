import * as webPush from 'web-push';

const publicKey = process.env.PULANGI_VAPID_PUBLIC_KEY;
const privateKey = process.env.PULANGI_VAPID_PRIVATE_KEY;
const subject = process.env.PULANGI_VAPID_SUBJECT;
const hasAnyVapidSetting = Boolean(publicKey || privateKey || subject);

if (hasAnyVapidSetting && !(publicKey && privateKey && subject)) {
  throw new Error(
    'PULANGI_VAPID_PUBLIC_KEY, PULANGI_VAPID_PRIVATE_KEY, and PULANGI_VAPID_SUBJECT must be configured together.',
  );
}

if (publicKey && privateKey && subject) {
  let subjectUrl: URL;
  try {
    subjectUrl = new URL(subject);
  } catch {
    throw new Error('PULANGI_VAPID_SUBJECT must be an HTTPS URL or mailto address.');
  }
  if (subjectUrl.protocol !== 'https:' && subjectUrl.protocol !== 'mailto:') {
    throw new Error('PULANGI_VAPID_SUBJECT must be an HTTPS URL or mailto address.');
  }
  webPush.setVapidDetails(subject, publicKey, privateKey);
}

export const vapidPublicKey = publicKey ?? null;
export const isPushConfigured = Boolean(publicKey && privateKey && subject);

export function isAllowedPushEndpoint(value: string): boolean {
  try {
    const endpoint = new URL(value);
    const hostname = endpoint.hostname.toLowerCase();
    const knownPushHost =
      hostname === 'fcm.googleapis.com' ||
      hostname === 'updates.push.services.mozilla.com' ||
      hostname === 'push.services.mozilla.com' ||
      hostname === 'web.push.apple.com' ||
      hostname.endsWith('.notify.windows.com');

    return endpoint.protocol === 'https:' && knownPushHost;
  } catch {
    return false;
  }
}

export type StoredPushSubscription = {
  endpoint: string;
  p256dh: string;
  auth: string;
  expirationTime: Date | null;
};

export async function sendPushNotification(
  subscription: StoredPushSubscription,
  payload: Record<string, unknown>,
): Promise<void> {
  if (!isPushConfigured) {
    throw new Error('Web Push is not configured.');
  }

  await webPush.sendNotification(
    {
      endpoint: subscription.endpoint,
      expirationTime: subscription.expirationTime?.getTime() ?? null,
      keys: {
        p256dh: subscription.p256dh,
        auth: subscription.auth,
      },
    },
    JSON.stringify(payload),
    { TTL: 3600, urgency: 'high' },
  );
}

export function getPushErrorStatus(error: unknown): number | undefined {
  if (
    typeof error === 'object' &&
    error !== null &&
    'statusCode' in error &&
    typeof error.statusCode === 'number'
  ) {
    return error.statusCode;
  }
  return undefined;
}
