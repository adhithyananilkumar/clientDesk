/**
 * End-to-end test of the main flow without a device or server: a ticket is created while
 * offline, queued, edited before it syncs, then replayed once the connection returns.
 * Supabase and SQLite are replaced with in-memory fakes; the outbox logic itself is real.
 */
type Row = { id: string; kind: string; payload: string };
const mockRows: Row[] = [];
const mockUpserts: { table: string; values: Record<string, unknown> }[] = [];
let mockFailNetwork = false;

jest.mock('@/services/local-db', () => ({
  outboxStore: {
    all: () => [...mockRows],
    add: (id: string, kind: string, op: unknown) => mockRows.push({ id, kind, payload: JSON.stringify(op) }),
    update: (id: string, op: unknown) => {
      const row = mockRows.find((r) => r.id === id);
      if (row) row.payload = JSON.stringify(op);
    },
    remove: (id: string) => {
      const i = mockRows.findIndex((r) => r.id === id);
      if (i >= 0) mockRows.splice(i, 1);
    },
  },
}));
jest.mock('@/services/query-client', () => ({ queryClient: { invalidateQueries: jest.fn() } }));
jest.mock('@/stores/toast-store', () => ({ toast: { error: jest.fn(), success: jest.fn() } }));
jest.mock('@/services/supabase', () => ({
  supabase: {
    from: (table: string) => ({
      upsert: async (values: Record<string, unknown>) => {
        if (mockFailNetwork) return { error: { message: 'Network request failed' } };
        mockUpserts.push({ table, values });
        return { error: null };
      },
    }),
  },
}));

import { onlineManager } from '@tanstack/react-query';

import { enqueue, flushOutbox, patchPendingTicket, pendingTicket, pendingTickets, useSyncStore } from '@/sync/outbox';
import type { Ticket } from '@/types/models';

const ticketOp = (id: string) => ({
  kind: 'ticket.create' as const,
  workspaceId: 'ws1',
  payload: {
    values: { id, workspace_id: 'ws1', title: 'Printer down', priority: 'high' },
    optimistic: { id, title: 'Printer down', priority: 'high', pending: true } as unknown as Ticket,
  },
});

beforeEach(() => {
  mockRows.length = 0;
  mockUpserts.length = 0;
  mockFailNetwork = false;
  onlineManager.setOnline(true);
  useSyncStore.getState().refresh();
});

describe('offline ticket creation', () => {
  it('queues, shows the optimistic row, folds in edits, then syncs once online', async () => {
    onlineManager.setOnline(false);
    enqueue('t1', ticketOp('t1'));
    expect(useSyncStore.getState().pending).toBe(1);
    expect(pendingTickets('ws1').map((t) => t.id)).toEqual(['t1']);
    expect(pendingTicket('t1')?.title).toBe('Printer down');

    // Offline: nothing is sent.
    await flushOutbox();
    expect(mockUpserts).toHaveLength(0);

    // An edit before sync is merged into the queued insert instead of a separate update.
    expect(patchPendingTicket('t1', { title: 'Printer on fire' })).toBe(true);
    expect(pendingTicket('t1')?.title).toBe('Printer on fire');

    onlineManager.setOnline(true);
    await flushOutbox();
    expect(mockUpserts).toEqual([{ table: 'tickets', values: expect.objectContaining({ id: 't1', title: 'Printer on fire' }) }]);
    expect(useSyncStore.getState().pending).toBe(0);
    expect(pendingTickets('ws1')).toEqual([]);
  });

  it('keeps the item queued when the network drops mid-replay', async () => {
    enqueue('t2', ticketOp('t2'));
    mockFailNetwork = true;
    await flushOutbox();
    expect(mockRows).toHaveLength(1);
    mockFailNetwork = false;
    await flushOutbox();
    expect(mockRows).toHaveLength(0);
    expect(mockUpserts).toHaveLength(1);
  });

  it('does not patch a ticket that is not queued', () => expect(patchPendingTicket('missing', { title: 'x' })).toBe(false));
});
