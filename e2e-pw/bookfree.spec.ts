import { test, expect } from '@playwright/test';
import { api, bookFree, iso } from './helpers';

// bookFree (helpers.ts) lets a test book on a database that earlier runs have already used. This proves it moves on when the place is taken,
// and that it still fails on any other refusal. Named to run before flows.spec.ts: it also takes the very place the floor-team test asks
// for (today, venue 1, slot 3), so that test only passes by moving to another one.

const a = api();
let n = Date.now() % 100000;
// days far ahead, chosen per run: a second run on the same database must not meet this run's bookings
const BASE = 1000 + (Date.now() % 2000);
const far = (k: number) => iso(BASE + k);
const body = (day: string, venue: string, slot: string, extra: Record<string, unknown> = {}) => ({
  eventDate: `${day}T00:00:00`, eventEndDate: `${day}T00:00:00`, personName: 'E2E Exec', guestName: `E2E Collision ${n}`, phonenumber: `96${String(n++).padStart(8, '0')}`,
  venueIds: venue, eventTypeId: 1, eventTimeIds: slot, eventStatusId: 2, eventFoodtypeId: 1, comment: 'e2e', guestCount: 30, ...extra,
});
const place = async (id: number) => { const e = await a.get(`/Events/${id}`); return { day: String(e.eventDate).slice(0, 10), venue: String(e.venueIds), slot: (e.eventTimeIdslist ?? []).map((t: any) => t.eventTimeId).join(',') }; };

test.describe('bookFree on a database that is already used', () => {
  test('the API really refuses a taken place (the premise)', async () => {
    const day = far(0);
    await a.post('/Events', body(day, '3', '2'));
    await expect(a.post('/Events', body(day, '3', '2'))).rejects.toThrow(/already booked/i);
  });

  test('a free place is used as asked, on the day asked for', async () => {
    const day = far(5);
    const e = await bookFree(a, body(day, '4', '3'), { keepDay: true });
    expect(e.day).toBe(day);
    expect(await place(e.eventsId)).toMatchObject({ day, venue: '4', slot: '3' });
  });

  test('keepDay: a taken venue and slot moves to another place on the same day', async () => {
    const day = far(10);
    const first = await bookFree(a, body(day, '5', '1'), { keepDay: true });
    const second = await bookFree(a, body(day, '5', '1'), { keepDay: true });
    const [p1, p2] = [await place(first.eventsId), await place(second.eventsId)];
    expect(p2.day, 'still the same day').toBe(day);
    expect(`${p2.venue}/${p2.slot}`, 'but not the same place').not.toBe(`${p1.venue}/${p1.slot}`);
  });

  test('keepDay: with every place on the day used, it fails instead of moving the day', async () => {
    const day = far(15);
    const used: string[] = [];
    let refused = '';
    // 8 venues with 4 slots each; a booking's set-up time blocks places too, so the day is full before all 32 are booked
    while (!refused && used.length <= 32) {
      try { used.push((await bookFree(a, body(day, '1', '1'), { keepDay: true })).day); } catch (e) { refused = String((e as Error).message); }
    }
    expect(refused).toMatch(/already booked|is not free/i);
    expect(used.length, 'many places were booked first').toBeGreaterThanOrEqual(8);
    expect([...new Set(used)], 'none moved to another day').toEqual([day]);
  });

  test('fixedPlace: a taken venue and slot keeps its place and moves to the next free day (the a11y test)', async () => {
    const day = far(20);
    const first = await bookFree(a, body(day, '8', '4'), { fixedPlace: true });
    const second = await bookFree(a, body(day, '8', '4'), { fixedPlace: true });
    const third = await bookFree(a, body(day, '8', '4'), { fixedPlace: true });
    expect(first.day).toBe(day);
    expect(second.day).toBe(far(21));
    expect(third.day).toBe(far(22));
    expect(await place(third.eventsId)).toMatchObject({ day: far(22), venue: '8', slot: '4' });
  });

  test('a multi-day booking keeps its length when the day moves', async () => {
    const day = far(30), end = far(32);
    await bookFree(a, body(day, '6', '2', { eventEndDate: `${end}T00:00:00` }), { fixedPlace: true });
    const moved = await bookFree(a, body(day, '6', '2', { eventEndDate: `${end}T00:00:00` }), { fixedPlace: true });
    const e = await a.get(`/Events/${moved.eventsId}`);
    expect(moved.day).toBe(far(33));
    expect(String(e.eventEndDate)).toContain(far(35));
  });

  test('any other refusal is not retried, it is raised at once', async () => {
    await expect(bookFree(a, body(far(40), '1', '1', { guestName: '' , phonenumber: 'not-a-number', eventTypeId: 0 }), { keepDay: true })).rejects.not.toThrow(/already booked/i);
  });

  test('the place the floor-team test asks for (today, venue 1, slot 3) is taken before it runs', async () => {
    const e = await bookFree(a, body(iso(0), '1', '3'), { keepDay: true });
    const p = await place(e.eventsId);
    // if this one had to move, an earlier run already held it; either way it is held now
    await expect(a.post('/Events', body(iso(0), p.venue, p.slot))).rejects.toThrow(/already booked/i);
  });
});
