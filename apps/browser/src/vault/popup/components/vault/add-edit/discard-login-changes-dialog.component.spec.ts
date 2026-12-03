import { OverlayContainer } from "@angular/cdk/overlay";
import { fakeAsync, TestBed, tick } from "@angular/core/testing";
import { provideNoopAnimations } from "@angular/platform-browser/animations";
import { provideRouter } from "@angular/router";

import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { CenterPositionStrategy, DialogModule, DialogService } from "@bitwarden/components";

import {
  DiscardLoginChangesDialogComponent,
  LoginChangesDialogData,
} from "./discard-login-changes-dialog.component";

describe("DiscardLoginChangesDialogComponent", () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DialogModule, DiscardLoginChangesDialogComponent],
      providers: [
        provideNoopAnimations(),
        provideRouter([]),
        { provide: I18nService, useValue: { t: (key: string) => key } },
      ],
    });
  });

  it("names the changed fields, focuses Keep editing, and keeps on Escape", fakeAsync(() => {
    const ref = TestBed.inject(DialogService).open<boolean, LoginChangesDialogData>(
      DiscardLoginChangesDialogComponent,
      {
        data: { fields: ["Password", "Username", "Notes"], action: "cancel" },
        positionStrategy: new CenterPositionStrategy(),
      },
    );
    const closed = jest.fn();
    ref.closed.subscribe(closed);
    TestBed.tick();
    tick();
    const overlay = TestBed.inject(OverlayContainer).getContainerElement();
    expect(Array.from(overlay.querySelectorAll("li"), (item) => item.textContent)).toEqual([
      "Password",
      "Username",
      "Notes",
    ]);
    const buttons = overlay.querySelectorAll("button");
    expect(buttons[0].textContent).toContain("keepEditingLogin");
    expect(document.activeElement).toBe(buttons[0]);
    expect(buttons[0].getAttribute("aria-describedby")).toBe("discard-login-changes-description");
    overlay.querySelector("[role=dialog]")!.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        keyCode: 27,
        bubbles: true,
      }),
    );
    tick();
    expect(closed).toHaveBeenCalledWith(undefined);
  }));

  it.each([0, 1])(
    "returns discard only from the explicit discard button (%s)",
    fakeAsync((buttonIndex: number) => {
      const ref = TestBed.inject(DialogService).open<boolean, LoginChangesDialogData>(
        DiscardLoginChangesDialogComponent,
        {
          data: { fields: ["Password"], action: "cancel" },
          positionStrategy: new CenterPositionStrategy(),
        },
      );
      const closed = jest.fn();
      ref.closed.subscribe(closed);
      TestBed.tick();
      tick();
      TestBed.inject(OverlayContainer)
        .getContainerElement()
        .querySelectorAll("button")
        [buttonIndex].click();
      tick();
      expect(closed).toHaveBeenCalledWith(buttonIndex === 1);
    }),
  );

  it("explains which fields Undo restores and keeps the safe action first", fakeAsync(() => {
    const ref = TestBed.inject(DialogService).open<boolean, LoginChangesDialogData>(
      DiscardLoginChangesDialogComponent,
      {
        data: { fields: ["Password", "Notes"], action: "undo" },
        positionStrategy: new CenterPositionStrategy(),
      },
    );
    const closed = jest.fn();
    ref.closed.subscribe(closed);
    TestBed.tick();
    tick();
    const overlay = TestBed.inject(OverlayContainer).getContainerElement();
    expect(overlay.textContent).toContain("undoLoginChangesTitle");
    expect(overlay.textContent).toContain("undoLoginChangesDescription");
    const buttons = overlay.querySelectorAll("button");
    expect(document.activeElement).toBe(buttons[0]);
    expect(buttons[1].textContent).toContain("undoLoginChanges");
    buttons[1].click();
    tick();
    expect(closed).toHaveBeenCalledWith(true);
  }));
});
