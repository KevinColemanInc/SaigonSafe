import { SimpleChanges } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { mock } from "jest-mock-extended";

import { EventCollectionService } from "@bitwarden/common/dirt/event-logs";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { PlatformUtilsService } from "@bitwarden/common/platform/abstractions/platform-utils.service";
import { CipherType, FieldType } from "@bitwarden/common/vault/enums";
import { CipherView } from "@bitwarden/common/vault/models/view/cipher.view";
import { FieldView } from "@bitwarden/common/vault/models/view/field.view";
import { IdentityView } from "@bitwarden/common/vault/models/view/identity.view";
import { LoginView } from "@bitwarden/common/vault/models/view/login.view";
import { ToastService } from "@bitwarden/components";

import { setSecondaryUsername } from "../../utils/secondary-username";

import { CustomFieldV2Component } from "./custom-fields-v2.component";

describe("CustomFieldV2Component", () => {
  let component: CustomFieldV2Component;
  let fixture: ComponentFixture<CustomFieldV2Component>;

  const currentCipher = new CipherView();
  currentCipher.type = CipherType.Login;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [],
      providers: [
        { provide: I18nService, useValue: { t: (key: string) => key } },
        { provide: EventCollectionService, useValue: mock<EventCollectionService>() },
        { provide: PlatformUtilsService, useValue: mock<PlatformUtilsService>() },
        { provide: ToastService, useValue: mock<ToastService>() },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CustomFieldV2Component);
    component = fixture.componentInstance;
    component.cipher = currentCipher;
    fixture.detectChanges();
  });

  it("updates fieldOptions on cipher change", () => {
    component.ngOnChanges({
      cipher: {
        currentValue: currentCipher,
        previousValue: null,
        firstChange: true,
        isFirstChange: () => true,
      },
    } as SimpleChanges);

    expect(component.fieldOptions).toEqual(LoginView.prototype.linkedFieldOptions);

    const newCipher = new CipherView();
    newCipher.type = CipherType.Identity;

    component.cipher = newCipher;
    component.ngOnChanges({
      cipher: {
        currentValue: newCipher,
        previousValue: currentCipher,
        firstChange: false,
        isFirstChange: () => false,
      },
    } as SimpleChanges);
    fixture.detectChanges();

    expect(component.fieldOptions).toEqual(IdentityView.prototype.linkedFieldOptions);
  });

  it("omits the secondary username without hiding other fields or showing an empty section", () => {
    component.cipher = new CipherView();
    component.cipher.type = CipherType.Login;
    setSecondaryUsername(component.cipher, "secondary");
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector("section")).toBeNull();
    const hidden = Object.assign(new FieldView(), {
      name: "Private field",
      type: FieldType.Hidden,
      value: "secret",
    });
    component.cipher.fields!.push(hidden);
    fixture.detectChanges();
    expect(component.fields).toEqual([hidden]);
    expect(fixture.nativeElement.querySelectorAll('[data-testid="custom-field"]')).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('input[type="password"]').value).toBe("secret");
  });
});
