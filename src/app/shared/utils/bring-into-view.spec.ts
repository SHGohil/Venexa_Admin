import { bringIntoView } from './bring-into-view';

describe('bringIntoView', () => {
  let box: HTMLElement;
  const item = (n: number) => box.children[n] as HTMLElement;

  beforeEach(() => {
    box = document.createElement('div');
    box.style.cssText = 'display: flex; width: 300px; overflow: auto;';
    box.innerHTML = '<i style="flex: none; width: 100px; height: 20px"></i>'.repeat(10);
    document.body.append(box);
  });
  afterEach(() => box.remove());

  it('puts an item that is out of sight in the middle', () => {
    bringIntoView(box, item(6), 'across');
    expect(box.scrollLeft).toBe(500);
  });

  it('leaves an item alone that can be seen whole', () => {
    box.scrollLeft = 20;
    bringIntoView(box, item(1), 'across');
    expect(box.scrollLeft).toBe(20);
  });

  it('counts an item under what stays at the left as out of sight', () => {
    box.style.scrollPaddingLeft = '100px';
    box.scrollLeft = 300;
    bringIntoView(box, item(3), 'across');
    expect(box.scrollLeft).toBe(150);
  });

  it('scrolls down in a box that is high', () => {
    box.style.cssText = 'width: 300px; height: 60px; overflow: auto;';
    Array.from(box.children).forEach(c => ((c as HTMLElement).style.display = 'block'));
    bringIntoView(box, item(9), 'down');
    expect(box.scrollTop).toBe(140);
  });

  it('does nothing while the box is folded away', () => {
    box.style.display = 'none';
    expect(() => bringIntoView(box, item(6), 'across')).not.toThrow();
    expect(box.scrollLeft).toBe(0);
  });
});
