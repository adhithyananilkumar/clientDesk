import { displayName, dueLabel, errorMessage, fileSize, firstName, greeting, ticketKey, timeAgo } from '@/utils/format';

describe('ticketKey', () => {
  it('pads the number and uses the workspace prefix', () => expect(ticketKey('ACME', 12)).toBe('ACME-00012'));
  it('falls back to CD when there is no prefix', () => expect(ticketKey(undefined, 3)).toBe('CD-00003'));
  it('shows a waiting label for offline tickets without a server number', () => expect(ticketKey('CD', 0)).toBe('Waiting to sync'));
});

describe('names', () => {
  it('prefers full name, then email local part, then fallback', () => {
    expect(displayName({ full_name: ' Ada Lovelace ', email: 'ada@x.io' })).toBe('Ada Lovelace');
    expect(displayName({ full_name: '', email: 'ada@x.io' })).toBe('ada');
    expect(displayName(null)).toBe('Unknown');
  });
  it('takes the first word as first name', () => expect(firstName('  Ada Byron Lovelace')).toBe('Ada'));
});

describe('timeAgo', () => {
  const now = Date.parse('2026-11-28T12:00:00Z');
  const ago = (ms: number) => new Date(now - ms).toISOString();
  it('buckets into now / minutes / hours / days', () => {
    expect(timeAgo(ago(10_000), now)).toBe('now');
    expect(timeAgo(ago(5 * 60_000), now)).toBe('5m');
    expect(timeAgo(ago(3 * 3_600_000), now)).toBe('3h');
    expect(timeAgo(ago(2 * 86_400_000), now)).toBe('2d');
  });
});

describe('dueLabel', () => {
  const now = new Date('2026-11-28T12:00:00');
  it('labels today, tomorrow and upcoming days', () => {
    expect(dueLabel('2026-11-28T18:00:00', now)).toBe('Due today');
    expect(dueLabel('2026-11-29T09:00:00', now)).toBe('Due tomorrow');
    expect(dueLabel('2026-12-01T09:00:00', now)).toBe('Due in 3 days');
  });
  it('labels overdue tickets with a pluralised day count', () => {
    expect(dueLabel('2026-11-27T09:00:00', now)).toBe('Overdue by 1 day');
    expect(dueLabel('2026-11-25T09:00:00', now)).toBe('Overdue by 3 days');
  });
});

describe('misc helpers', () => {
  it('formats file sizes', () => {
    expect(fileSize(512)).toBe('512 B');
    expect(fileSize(2048)).toBe('2 KB');
    expect(fileSize(5 * 1024 * 1024)).toBe('5.0 MB');
  });
  it('greets by time of day', () => {
    expect(greeting(8)).toBe('Good morning');
    expect(greeting(14)).toBe('Good afternoon');
    expect(greeting(20)).toBe('Good evening');
  });
});

describe('errorMessage', () => {
  it('turns network failures into an offline hint', () => expect(errorMessage(new Error('Network request failed'))).toMatch(/offline/));
  it('maps RLS errors to a permission message', () =>
    expect(errorMessage({ message: 'new row violates row-level security policy' })).toMatch(/permission/));
  it('maps expired sessions', () => expect(errorMessage({ message: 'JWT expired' })).toMatch(/sign in again/));
  it('returns the fallback for very long unknown messages', () => expect(errorMessage({ message: 'x'.repeat(300) }, 'Nope')).toBe('Nope'));
});
