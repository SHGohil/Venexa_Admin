import { goToFirstMistake } from './first-mistake';

describe('goToFirstMistake', () => {
  let page: HTMLElement;
  const field = (id: string, attributes = '') => `<div class="ui-field"><label for="${id}">${id}</label><input id="${id}" ${attributes}><span class="ui-err">Why</span></div>`;
  const wait = () => new Promise(done => setTimeout(done));
  const cursor = () => document.activeElement?.id;

  beforeEach(() => {
    page = document.createElement('div');
    document.body.append(page);
  });
  afterEach(() => page.remove());

  it('goes to the first field that is wrong and brings its label and message on screen', async () => {
    page.innerHTML = `<div class="ui-modal-pane" style="height: 120px; overflow: auto">${field('fine')}${field('gone', 'aria-invalid="true" hidden')}
      ${field('first', 'aria-invalid="true"')}<div style="height: 900px"></div>${field('second', 'aria-invalid="true"')}</div>`;
    const pane = page.firstElementChild as HTMLElement;
    pane.scrollTop = pane.scrollHeight;
    goToFirstMistake();
    await wait();

    expect(cursor()).toBe('first');
    const seen = pane.getBoundingClientRect();
    const box = document.getElementById('first')!.parentElement!.getBoundingClientRect();
    expect(box.top).toBeGreaterThanOrEqual(seen.top);
    expect(box.bottom).toBeLessThanOrEqual(seen.bottom);
  });

  it('looks in the window on top, not in the page or the window behind it', async () => {
    page.innerHTML = `${field('page', 'aria-invalid="true"')}<div class="ui-modal-pane">${field('behind', 'aria-invalid="true"')}</div>
      <div class="ui-modal-pane">${field('top', 'aria-invalid="true"')}</div>`;
    goToFirstMistake();
    await wait();
    expect(cursor()).toBe('top');

    goToFirstMistake(page.querySelector('.ui-field')!);
    await wait();
    expect(cursor()).withContext('or where it is told to look').toBe('page');
  });

  it('leaves the cursor alone when nothing is wrong', async () => {
    page.innerHTML = field('fine');
    document.getElementById('fine')!.focus();
    goToFirstMistake();
    await wait();
    expect(cursor()).toBe('fine');
  });
});
