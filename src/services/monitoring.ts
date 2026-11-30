import * as Sentry from '@sentry/react-native';

import { env } from '@/config';

/** Crash and error reporting. Inactive unless EXPO_PUBLIC_SENTRY_DSN is set. */
export function initMonitoring() {
  if (!env.sentryDsn) return;
  Sentry.init({
    dsn: env.sentryDsn,
    tracesSampleRate: 0.2,
    sendDefaultPii: false,
    enabled: !__DEV__,
  });
}

export function reportError(error: unknown, context?: Record<string, unknown>) {
  if (__DEV__) console.warn('[ClientDesk]', error, context ?? '');
  if (env.sentryDsn) Sentry.captureException(error, context ? { extra: context } : undefined);
}

export const wrapRoot = <P extends object>(component: React.ComponentType<P>) =>
  env.sentryDsn ? (Sentry.wrap(component as React.ComponentType<Record<string, unknown>>) as unknown as React.ComponentType<P>) : component;

/**
 * One product-analytics event. Sent to Sentry as a counter metric (no user data attached),
 * and only when a DSN is configured and the app is not a dev build.
 */
export function trackEvent(name: 'ticket_created', attributes?: Record<string, string | number | boolean>) {
  if (__DEV__) console.log('[analytics]', name, attributes ?? '');
  if (!env.sentryDsn) return;
  try {
    Sentry.metrics.count(name, 1, attributes ? { attributes } : undefined);
  } catch (error) {
    reportError(error, { where: 'trackEvent' });
  }
}
