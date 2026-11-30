jest.mock('@/services/supabase', () => ({ supabase: {} }));
jest.mock('@/services/monitoring', () => ({ trackEvent: jest.fn() }));
jest.mock('@/features/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/sync/outbox', () => ({ enqueue: jest.fn(), flushOutbox: jest.fn(), patchPendingTicket: jest.fn(), pendingTicket: jest.fn() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'uuid' }));
jest.mock('expo-file-system', () => ({ File: class {} }));

import { z } from 'zod';

import { UPLOAD } from '@/constants/tickets';
import { activeFilterCount, DEFAULT_FILTERS, parseTicketNumber, validateFile } from '@/features/tickets/api';
import { fieldErrors } from '@/utils/form';

describe('parseTicketNumber', () => {
  it.each([
    ['CD-00012', 12],
    ['#12', 12],
    ['12', 12],
    ['acme-007', 7],
  ])('parses %s', (input, expected) => expect(parseTicketNumber(input)).toBe(expected));
  it('returns null for free text', () => expect(parseTicketNumber('printer is broken')).toBeNull());
});

describe('activeFilterCount', () => {
  it('counts only the default open/in-progress status filter for the defaults', () => expect(activeFilterCount(DEFAULT_FILTERS)).toBe(1));
  it('is zero when nothing is refined', () => expect(activeFilterCount({ ...DEFAULT_FILTERS, status: [] })).toBe(0));
  it('counts each refinement once', () => {
    expect(activeFilterCount({ ...DEFAULT_FILTERS, status: ['open', 'closed'], due: 'overdue', created: '7d' })).toBe(3);
  });
});

describe('validateFile', () => {
  const ok = { uri: 'file://a.png', name: 'a.png', mimeType: 'image/png', size: 1000 };
  it('accepts a supported small file', () => expect(validateFile(ok)).toBeNull());
  it('rejects unsupported types', () => expect(validateFile({ ...ok, mimeType: 'application/x-msdownload' })).toMatch(/supported/));
  it('rejects files over the size limit', () => expect(validateFile({ ...ok, size: UPLOAD.maxBytes + 1 })).toMatch(/larger than 10 MB/));
  it('rejects empty files', () => expect(validateFile({ ...ok, size: 0 })).toMatch(/empty/));
});

describe('fieldErrors', () => {
  it('returns the first message per field', () => {
    const schema = z.object({ title: z.string().min(3, 'Too short'), email: z.email('Bad email') });
    const result = schema.safeParse({ title: 'a', email: 'nope' });
    expect(result.success).toBe(false);
    if (!result.success) expect(fieldErrors(result.error)).toEqual({ title: 'Too short', email: 'Bad email' });
  });
});
