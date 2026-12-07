// Idempotency keys for writes that must not happen twice (code review F8).
//
// A form that records something gets one key when it is opened and sends it with every submit. If the first submit reached
// the server but its answer was lost (a timeout, a dropped connection) and the person presses Save again, the server sees
// the same key and answers with what it already recorded instead of recording it a second time.

/** A random version 4 GUID. */
export function newRequestId(): string {
  const c: Crypto | undefined = typeof crypto !== 'undefined' ? crypto : undefined;
  if (c?.randomUUID) {
    return c.randomUUID();
  }
  // randomUUID exists only on HTTPS and localhost pages; getRandomValues is available everywhere, so a page served over plain
  // HTTP inside the venue's network still gets a proper random GUID.
  const b = new Uint8Array(16);
  c!.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;   // version 4
  b[8] = (b[8] & 0x3f) | 0x80;   // RFC 4122 variant
  const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/**
 * The key of one form: the same value for every submit (a retry, a double click) until `renew()` is called, which a form
 * does when it is opened again or after a submit succeeded.
 */
export class RequestId {
  private id = newRequestId();

  get value(): string { return this.id; }

  renew(): void { this.id = newRequestId(); }
}
