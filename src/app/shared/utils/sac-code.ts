/** An HSN/SAC code is 4, 6 or 8 digits, as the API's Gst.CheckCode; an empty one is allowed. It prints on the invoice and goes into the GST return (QUO-09). */
export function isSacCode(code: string | null | undefined): boolean {
  return /^(\d{4}|\d{6}|\d{8})?$/.test((code ?? '').trim());
}
