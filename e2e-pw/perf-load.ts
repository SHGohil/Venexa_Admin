import { Api, iso } from './helpers';

// Backlog T37: the throwaway copy of the local database has 1,585 enquiries but almost no money or day-of-event work, so on its own
// it cannot show a screen that slows down as bookings fill up. This adds what a venue in its first months of use would have, through
// the API (so every rule applies): a busy day today (8 events, each with tasks, staff and a run of show) and 50 confirmed bookings over
// the next weeks, each with an accepted quote, an advance, a payment plan and, for half of them, an invoice. Only ever run against the
// throwaway copy (run-e2e.ps1). The caller checks it is not there already (perf.spec.ts).

export const TAG = 'Perf load';

export async function pilotLoad(a: Api, log = (s: string) => console.log(s)): Promise<void> {
  const venues: number[] = (await a.get('/Venues')).filter((v: any) => v.isActive).map((v: any) => v.venueId);
  const slots: number[] = (await a.get('/EventTimes')).filter((t: any) => t.isActive).map((t: any) => t.eventTimeId);
  const types: number[] = (await a.get('/EventTypes')).map((t: any) => t.eventTypeId);
  const packs: number[] = (await a.get('/EventFoodtypes')).map((t: any) => t.eventFoodtypeId);
  const modes: number[] = (await a.get('/PaymentModes')).map((m: any) => m.paymentModeId);
  const people: number[] = (await a.get('/Operations/people')).map((p: any) => p.userId).slice(0, 6);
  await a.post('/Settings/business', { legalName: 'E2E Venue', stateCode: '36', gstin: '36ABCDE1234F1Z5' });

  let n = 0;
  async function confirmed(dayOffset: number, venue: number, slot: number, guests: number): Promise<{ id: number; total: number }> {
    n += 1;
    const e = await a.post('/Events', {
      eventDate: `${iso(dayOffset)}T00:00:00`, eventEndDate: `${iso(dayOffset)}T00:00:00`, personName: 'Perf Exec', guestName: `${TAG} ${n}`,
      phonenumber: `96${String(10000000 + n).slice(-8)}`, venueIds: String(venue), eventTypeId: types[n % types.length], eventTimeIds: String(slot),
      eventStatusId: 0, eventFoodtypeId: packs[n % packs.length], comment: 'pilot load', guestCount: guests,
    });
    const q = await a.post('/Quotes', { eventsId: e.eventsId, lines: [
      { description: 'Hall hire', quantity: 1, unit: 'slot', unitPrice: 60000, gstRate: 18, discountPercent: 0, sacCode: '997212' },
      { description: 'Veg plate', quantity: guests, unit: 'plate', unitPrice: 1100, gstRate: 5, discountPercent: 0, sacCode: '996334' },
      { description: 'Decor', quantity: 1, unit: 'event', unitPrice: 25000, gstRate: 18, discountPercent: 0, sacCode: '997212' },
    ] });
    await a.post(`/Quotes/${q.quoteId}/send`);
    await a.post(`/Quotes/${q.quoteId}/accept`);
    const total = (await a.get(`/Payments/event/${e.eventsId}`)).billed;
    const advance = Math.round(total * 0.3);
    await a.post('/Payments', { eventsId: e.eventsId, amount: advance, paymentModeId: modes[n % modes.length], receivedOn: `${iso(0)}T00:00:00`, reference: `PERF-${n}` });
    const ev = await a.get(`/Events/${e.eventsId}`);
    if (ev.eventStatusId !== 2)
      await a.post(`/Events/${e.eventsId}`, { eventsId: e.eventsId, eventDate: ev.eventDate, eventEndDate: ev.eventEndDate, personName: ev.personName, guestName: ev.guestName,
        phonenumber: ev.phonenumber, venueIds: ev.venueIds, eventTypeId: ev.eventType?.eventTypeId ?? types[0], eventTimeIds: (ev.eventTimeIdslist ?? []).map((t: any) => t.eventTimeId).join(','),
        eventStatusId: 2, eventFoodtypeId: ev.eventFoodTypeId ?? packs[0], comment: ev.comment ?? 'pilot load' });
    const rest = total - advance, second = Math.round(rest / 2);
    await a.put(`/Payments/event/${e.eventsId}/plan`, { instalments: [
      { label: 'Advance', amount: advance, dueDate: `${iso(0)}T00:00:00` },
      { label: 'Second payment', amount: second, dueDate: `${iso(Math.max(1, dayOffset - 20))}T00:00:00` },
      { label: 'Balance', amount: rest - second, dueDate: `${iso(Math.max(1, dayOffset - 3))}T00:00:00` },
    ] });
    if (n % 2 === 0) await a.post('/Invoices', { quoteId: q.quoteId });
    return { id: e.eventsId, total };
  }

  log('  pilot load: a busy day today');
  for (let i = 0; i < 8; i++) {
    const b = await confirmed(0, venues[i % venues.length], slots[Math.floor(i / venues.length) % slots.length], 150 + i * 40);
    for (let t = 0; t < 6; t++)
      await a.post(`/Operations/event/${b.id}/tasks`, { title: `Task ${t + 1}`, assigneeUserId: people[t % people.length] ?? null, dueDate: `${iso(t < 3 ? 0 : -1)}T00:00:00`, dueTime: '10:00' });
    await a.put(`/Operations/event/${b.id}/staff`, people.slice(0, 4).map((u, k) => ({ userId: u, roleLabel: ['Captain', 'Kitchen', 'Decor', 'Security'][k], shiftStart: '10:00', shiftEnd: '23:00' })));
    await a.put(`/Operations/event/${b.id}/run-of-show`, ['Setup', 'Guests arrive', 'Lunch opens', 'Speeches', 'Close'].map((title, k) => ({ day: `${iso(0)}T00:00:00`, startTime: `${String(10 + k * 2).padStart(2, '0')}:00`, endTime: `${String(11 + k * 2).padStart(2, '0')}:30`, title, ownerUserId: people[k % people.length] ?? null })));
  }

  log('  pilot load: 50 confirmed bookings');
  for (let i = 0; i < 50; i++) await confirmed(1 + i, venues[i % venues.length], slots[i % slots.length], 100 + (i % 10) * 50);
}
