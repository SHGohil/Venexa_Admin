import { menuClosed } from './menu-closed';

// UI-14 (24 Dec 2026)
describe('menuClosed', () => {
  it('waits until the menu has closed and given the keyboard back, which happens right after the item ran', async () => {
    const order: string[] = [];
    const opened = menuClosed().then(() => order.push('question'));
    order.push('menu closes');
    await Promise.resolve().then(() => order.push('and anything it left waiting'));
    await opened;
    expect(order).toEqual(['menu closes', 'and anything it left waiting', 'question']);
  });
});
