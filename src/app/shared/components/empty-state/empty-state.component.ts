import { ChangeDetectionStrategy, Component, Input } from "@angular/core";

/** A friendly "nothing here yet" block: an icon, a short title, a line of help and (projected) an action button. */
@Component({
  selector: "app-empty-state",
  templateUrl: "./empty-state.component.html",
  styleUrls: ["./empty-state.component.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class EmptyStateComponent {
  @Input() icon = "file";
  @Input() title = "Nothing here yet";
  @Input() text = "";
  /** "error" when the list could not be loaded: tinted in the error colour and announced, so a failure never reads as "nothing here". */
  @Input() tone: "neutral" | "error" = "neutral";
}
