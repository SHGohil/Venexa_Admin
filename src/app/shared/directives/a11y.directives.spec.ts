import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { UiFieldA11yDirective } from './a11y.directives';

@Component({
  template: `
    <form [formGroup]="form">
      <div class="ui-field"><input id="mail" formControlName="mail" aria-describedby="help">
        @if (form.controls.mail.invalid && form.controls.mail.touched) { <span class="ui-err">Enter a valid address.</span> }
        <span id="help">Where replies go.</span></div>
      <table><tr><td><input id="qty" formControlName="qty">
        @if (form.controls.qty.invalid) { <span class="ui-err">Above 0.</span> }</td></tr></table>
    </form>`,
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
class HostComponent {
  readonly form = new FormGroup({ mail: new FormControl('', Validators.email), qty: new FormControl(1, Validators.min(1)) });
}

describe('a field that is wrong', () => {
  let fixture: ComponentFixture<HostComponent>;
  const field = (id: string) => fixture.nativeElement.querySelector(`#${id}`) as HTMLInputElement;
  /** What a screen reader reads after the field's name. */
  const describedBy = (id: string) => (field(id).getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean)
    .map(ref => (fixture.nativeElement.querySelector(`#${ref}`) as HTMLElement).textContent);
  const draw = async () => { fixture.changeDetectorRef.markForCheck(); fixture.detectChanges(); await fixture.whenStable(); };

  beforeEach(async () => {
    TestBed.configureTestingModule({ imports: [ReactiveFormsModule], declarations: [HostComponent, UiFieldA11yDirective] });
    fixture = TestBed.createComponent(HostComponent);
    await draw();
  });

  it('points at its message once that is there, keeps its help text, and lets go when it is put right', async () => {
    const mail = fixture.componentInstance.form.controls.mail;
    mail.setValue('nope');
    mail.markAsDirty();
    await draw();
    expect(field('mail').getAttribute('aria-invalid')).toBe('true');
    expect(describedBy('mail')).withContext('typing: the message waits until the field is left').toEqual(['Where replies go.']);

    mail.markAsTouched();
    await draw();
    expect(describedBy('mail')).toEqual(['Enter a valid address.', 'Where replies go.']);

    mail.setValue('a@tests.invalid');
    await draw();
    expect(field('mail').hasAttribute('aria-invalid')).toBe(false);
    expect(describedBy('mail')).toEqual(['Where replies go.']);
  });

  it('finds the message in a table cell too', async () => {
    fixture.componentInstance.form.controls.qty.setValue(0);
    fixture.componentInstance.form.markAllAsTouched();
    await draw();
    expect(describedBy('qty')).toEqual(['Above 0.']);
  });
});
