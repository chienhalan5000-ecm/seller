// The rules of the order screens: what a seller may do in which state, and the search.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { act, actions, current, finds, type State, stillWaiting } from '../../resources/js/seller/orders.ts';

const order = (id: string, status: State = 'waiting') => ({
  id,
  status,
  receiver: 'Trần Minh Anh',
  note: null as string | null,
  changed_at: '2026-12-25T02:12:00Z' as string | null,
  events: [{ at: '2026-12-25T02:12:00Z' as string | null, text: 'Người mua đặt hàng' }],
});

test('only an order that waits for the carrier can be handed over or cancelled', () => {
  assert.deepEqual(actions, {
    waiting: ['cancel', 'hand_over'],
    shipping: [],
    delivered: [],
    failed: [],
    cancelled: [],
  });
  for (const status of ['shipping', 'delivered', 'failed', 'cancelled'] as const) {
    const before = order(`other-${status}`, status);
    act(before, 'hand_over');
    act(before, 'cancel', 'Hết hàng');
    assert.equal(current(before), before);
  }
});

test('a parcel that was handed over is on its way, and cannot be cancelled any more', () => {
  const before = order('A');
  act(before, 'hand_over');
  const after = current(before);
  assert.equal(after.status, 'shipping');
  assert.equal(after.changed_at, null); // a moment ago
  assert.deepEqual(
    after.events.map(({ text }) => text),
    ['Người mua đặt hàng', 'Đã giao cho hãng'],
  );
  act(after, 'cancel', 'Hết hàng');
  assert.equal(current(before).status, 'shipping');
  assert.equal(current(order('B')).status, 'waiting'); // the others stay as they are
});

test('a cancelled order keeps the reason, and without a reason nothing is cancelled', () => {
  const before = order('C');
  act(before, 'cancel');
  assert.equal(current(before).status, 'waiting');
  act(before, 'cancel', 'Hết hàng');
  assert.deepEqual([current(before).status, current(before).note], ['cancelled', 'Shop huỷ: Hết hàng.']);
});

test('the search finds any part of the number and the start of each word of the name', () => {
  const example = order('ECM2612250001-1');
  for (const words of ['', '  ', 'ecm2612250001-1', '0001-1', ' 261225 ', 'tran minh', 'ANH', 'Trần']) {
    assert.ok(finds(example, words), words);
  }
  for (const words of ['0002', 'inh', 'tran bao']) assert.ok(!finds(example, words), words);
});

test('the number of orders that wait follows what the seller does', () => {
  const before = stillWaiting(10);
  act(order('D'), 'hand_over');
  assert.equal(stillWaiting(10), before - 1);
  act(order('E'), 'cancel', 'Hết hàng');
  act(order('F'), 'cancel'); // no reason, so nothing happens
  act(order('G', 'shipping'), 'cancel', 'Hết hàng');
  assert.equal(stillWaiting(10), before - 2);
  assert.equal(stillWaiting(0), 0);
});
