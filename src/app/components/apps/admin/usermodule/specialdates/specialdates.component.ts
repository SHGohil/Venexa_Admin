import { Component, OnInit, ChangeDetectionStrategy, HostListener, inject } from '@angular/core';
import { HasUnsavedChanges, warnOnUnload } from 'src/app/shared/guard/unsaved-changes.guard';
import { FormBuilder } from '@angular/forms';
import { ModalService } from 'src/app/shared/services/modal.service';
import { SpecialdatesService } from 'src/app/shared/services/specialdates.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { apiErrorText } from 'src/app/shared/utils/api-error';
import { pageError } from 'src/app/shared/utils/page-error';

@Component({
    selector: 'app-specialdates',
    templateUrl: './specialdates.component.html',
    styleUrls: ['./specialdates.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class SpecialdatesComponent implements OnInit, HasUnsavedChanges {
  /** Ticks not yet saved were lost without a word on leaving the screen (review N-UI-12). */
  hasUnsavedChanges(): boolean { return this.unsaved && !this.saving; }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void { warnOnUnload(event, this.hasUnsavedChanges()); }

  private service = inject(SpecialdatesService);
  private modalService = inject(ModalService);
  private fb = inject(FormBuilder);
  private toast = inject(ToastService);

  /** What the signed-in user may do. Drives which buttons and forms are shown. */
  public perm = inject(PermissionService);

  loginid: any;
  calenderdata: any;
  currentYear: number;
  selectedDates: any[] = []; // Combined array for selected and special dates
  loginroleid: any;
  /** The year's days and the saved special dates are loading. Save waits for both: saving before the saved dates arrived posted an
   * empty list and wiped every special date of the year. */
  calendarLoading = true;
  datesLoading = true;
  /** Either list could not be loaded: say so, and keep Save off. */
  loadFailed = '';
  saving = false;

  get canSave(): boolean {
    return !this.calendarLoading && !this.datesLoading && !this.loadFailed && !this.saving;
  }

  /** Loads the year and the saved dates again after a failure. */
  reload(): void {
    this.loadFailed = '';
    this.getcalederdates(this.currentYear);
    this.getselecteddate();
  }

  constructor() {
    let user;
    if (typeof window !== 'undefined' && window.localStorage) {
      user = localStorage.getItem('user');
    }
    const userdata = JSON.parse(user);
    this.loginid = userdata.userdata.userId;
  }

  ngOnInit(): void {
    let user;
    if (typeof window !== 'undefined' && window.localStorage) {
      user = localStorage.getItem('user');
    }
    const userdata = JSON.parse(user);
    if(userdata!=undefined){

      this.loginroleid = userdata.userdata.roleId;
    }
    this.currentYear = new Date().getFullYear();
    this.getcalederdates(this.currentYear);
    this.getselecteddate();
  }
  /** Dates selected in the year being shown (the list also holds other years' dates, which are kept as they are). */
  get selectedThisYear(): number {
    return this.selectedDates.filter(d => typeof d === 'string' && d.startsWith(String(this.currentYear))).length;
  }

  selectDate(date: string, i: number) {
    // Remove the time part from the date string
    const dateWithoutTime = date.split('T')[0];

    const isSelected = this.isSelected(dateWithoutTime, i);
    if (!isSelected) {
        // Check if the date is not already in the array
        if (!this.selectedDates.includes(dateWithoutTime)) {
            this.selectedDates.push(dateWithoutTime); // Add to selectedDates array without time
        }
    } else {
        this.selectedDates = this.selectedDates.filter(d => d !== dateWithoutTime); // Remove from selectedDates array
    }
}

  

  isSelected(date: string, index: number): boolean {
    // The day as written ("2026-01-05"). It went through new Date(date + 'Z'), which Safari cannot read: the tick threw there (review N-UI-19).
    const isoDate = String(date).slice(0, 10);
    return this.selectedDates.some(selectedDate => {
      if (typeof selectedDate === 'string') {
        return selectedDate === isoDate; // Compare directly if selectedDate is a string
      } else if (selectedDate instanceof Date) {
        const isoSelectedDate = selectedDate.toISOString().slice(0, 10); // Convert selectedDate to ISO format date in UTC
        return isoSelectedDate === isoDate; // Compare only the date part
      }
      return false;
    });
  }
                                                                                                                                                                               
  

  getcalederdates(id) {
    this.calendarLoading = true;
    this.service.calenderdates(id).subscribe({
      next: (apidata: []) => {
        this.calenderdata = apidata;
        this.calendarLoading = false;
      },
      error: e => {
        this.calendarLoading = false;
        this.loadFailed = pageError(e);
      },
    });
  }

  getselecteddate() {
    this.datesLoading = true;
    this.service.specialdates().subscribe({ error: e => { this.datesLoading = false; this.loadFailed = pageError(e); }, next: (apidata: []) => {
      this.datesLoading = false;
      // Replace the list rather than appending to it. This runs again after every save,
      // and appending put each date in the array twice, so the header count doubled and
      // the next save would have posted every date twice.
      this.selectedDates = Array.from(new Set(apidata.map((c: any) => c.date)));
      this.savedKey = this.datesKey();
    } });
  }

  // ---- the year shown ----------------------------------------------------------------------------------------------
  // Only the current year could be shown, so in December next year's festival dates could not be marked (UI review, 11 Dec 2026).

  private readonly thisYear = new Date().getFullYear();
  /** What was last loaded or saved, to tell whether ticks are waiting for Save. */
  private savedKey = '';
  private datesKey(): string { return [...this.selectedDates].sort().join(','); }
  get unsaved(): boolean { return !this.datesLoading && this.datesKey() !== this.savedKey; }
  get canGoBack(): boolean { return this.currentYear > this.thisYear - 1; }
  get canGoOn(): boolean { return this.currentYear < this.thisYear + 2; }

  /** Shows the year before or after. The server saves one year at a time, so ticks not yet saved are saved or dropped first. */
  showYear(delta: number): void {
    const year = this.currentYear + delta;
    if (year < this.thisYear - 1 || year > this.thisYear + 2 || this.saving) { return; }
    const go = () => { this.currentYear = year; this.getcalederdates(year); };
    if (!this.unsaved) { go(); return; }
    Swal.fire({
      icon: 'question', titleText: `The changes to ${this.currentYear} are not saved`,
      text: 'Stay to save them first, or leave them out and look at another year.',
      showDenyButton: true,
      confirmButtonText: 'Stay here', denyButtonText: 'Leave them out',
    }).then(r => {
      if (r.isDenied) { this.selectedDates = this.savedKey ? this.savedKey.split(',') : []; go(); }
    });
  }
  
  getFormattedDate(date: string): string {
    // the day of month as written, with no date parsing (which differs between browsers)
    return String(date).slice(8, 10);
  }

  post() {
    if (!this.canSave) return;
    this.saving = true;
    const obj = {
      "dates": this.selectedDates, // Assuming this is where you want to post selected dates
      "year": this.currentYear,
      "createdBy": this.loginid,
      "createdDate": new Date(),
    };
    this.service.postspecialdates(obj).subscribe(apidata=>{
      this.saving = false;
      this.toast.success('Saved', 'The special dates are updated on the calendar.');
      this.getselecteddate();
      },
      
      error => {
        this.saving = false;
        Swal.fire({
          icon: 'error',
          title: 'Not saved',
          text: apiErrorText(error, 'The special dates could not be saved. Please try again.'),
        });
      
      })
  }
}
