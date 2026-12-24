import { Pipe, PipeTransform } from '@angular/core';

/**
 * A booking's status by the name the API sends, in the word the app uses everywhere (the badge's word): the status list in the
 * database calls the third one "Confirm", and Function sheet, Event operations and four more places showed it like that (UI-40,
 * 24 Dec 2026). Where the page has the status's number, use <app-status-badge>.
 */
export function statusWord(name: string | null | undefined): string {
  const word = (name ?? '').trim();
  return word === 'Confirm' ? 'Confirmed' : word;
}

@Pipe({ name: 'statusWord' })
export class StatusWordPipe implements PipeTransform {
  transform(name: string | null | undefined): string { return statusWord(name); }
}
