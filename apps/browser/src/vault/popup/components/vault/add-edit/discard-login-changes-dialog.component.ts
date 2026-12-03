import { DIALOG_DATA } from "@angular/cdk/dialog";
import { ChangeDetectionStrategy, Component, inject } from "@angular/core";

import { ButtonModule, DialogModule, DialogRef, IconComponent } from "@bitwarden/components";
import { I18nPipe } from "@bitwarden/ui-common";

export type LoginChangesDialogData = {
  fields: string[];
  action: "undo" | "cancel";
};

@Component({
  selector: "app-discard-login-changes-dialog",
  template: `
    <bit-simple-dialog>
      <bit-icon
        bitDialogIcon
        name="bwi-exclamation-triangle"
        class="tw-text-warning"
        aria-hidden="true"
      />
      <span bitDialogTitle>{{
        (data.action === "undo" ? "undoLoginChangesTitle" : "discardLoginChangesTitle") | i18n
      }}</span>
      <div bitDialogContent id="discard-login-changes-description">
        <p>
          {{
            (data.action === "undo"
              ? "undoLoginChangesDescription"
              : "discardLoginChangesDescription"
            ) | i18n
          }}
        </p>
        <ul class="tw-list-disc tw-pl-5 tw-mb-0 tw-text-start">
          @for (field of data.fields; track $index) {
            <li>{{ field }}</li>
          }
        </ul>
      </div>
      <ng-container bitDialogFooter>
        <button
          type="button"
          bitButton
          buttonType="secondary"
          aria-describedby="discard-login-changes-description"
          (click)="dialogRef.close(false)"
        >
          {{ "keepEditingLogin" | i18n }}
        </button>
        <button
          type="button"
          bitButton
          buttonType="danger"
          aria-describedby="discard-login-changes-description"
          (click)="dialogRef.close(true)"
        >
          {{ (data.action === "undo" ? "undoLoginChanges" : "discardLoginChanges") | i18n }}
        </button>
      </ng-container>
    </bit-simple-dialog>
  `,
  imports: [ButtonModule, DialogModule, IconComponent, I18nPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DiscardLoginChangesDialogComponent {
  protected readonly data = inject<LoginChangesDialogData>(DIALOG_DATA);
  protected readonly dialogRef = inject<DialogRef<boolean>>(DialogRef);
}
