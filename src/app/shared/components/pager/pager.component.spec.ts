import { ClientPage } from './pager.component';

describe('ClientPage', () => {
  const list = Array.from({ length: 23 }, (_, i) => i + 1);

  it('returns the current page of rows', () => {
    const pg = new ClientPage();
    pg.size = 10;
    pg.page = 2;
    expect(pg.rows(list)).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
  });

  it('clamps a page past the end to the last page without writing it back', () => {
    const pg = new ClientPage();
    pg.size = 10;
    pg.page = 9;
    expect(pg.rows(list)).toEqual([21, 22, 23]);
    expect(pg.page).toBe(9);
  });

  it('treats a missing list as empty, and a new size starts at page 1', () => {
    const pg = new ClientPage();
    expect(pg.rows(null)).toEqual([]);
    pg.page = 3;
    pg.setSize(50);
    expect(pg.page).toBe(1);
    expect(pg.rows(list).length).toBe(23);
  });
});
