import { DatePipe } from "@angular/common";
import { Component } from "@angular/core";
import { ComponentFixture, fakeAsync, TestBed, tick } from "@angular/core/testing";
import { mock, MockProxy } from "jest-mock-extended";
import { BehaviorSubject, of } from "rxjs";

import { AuditService } from "@bitwarden/common/abstractions/audit.service";
import { EventCollectionService, EventType } from "@bitwarden/common/dirt/event-logs";
import { ConfigService } from "@bitwarden/common/platform/abstractions/config/config.service";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { PlatformUtilsService } from "@bitwarden/common/platform/abstractions/platform-utils.service";
import { CipherType, FieldType } from "@bitwarden/common/vault/enums";
import { Cipher } from "@bitwarden/common/vault/models/domain/cipher";
import { CipherView } from "@bitwarden/common/vault/models/view/cipher.view";
import { Fido2CredentialView } from "@bitwarden/common/vault/models/view/fido2-credential.view";
import { FieldView } from "@bitwarden/common/vault/models/view/field.view";
import { LoginView } from "@bitwarden/common/vault/models/view/login.view";
import {
  CenterPositionStrategy,
  DialogRef,
  DialogService,
  ToastService,
} from "@bitwarden/components";

import { getSecondaryUsernameField, setSecondaryUsername } from "../../../utils/secondary-username";
import { CipherFormGenerationService } from "../../abstractions/cipher-form-generation.service";
import { TotpCaptureService } from "../../abstractions/totp-capture.service";
import { CipherFormContainer } from "../../cipher-form-container";
import { AutofillOptionsComponent } from "../autofill-options/autofill-options.component";
import { CustomFieldsComponent } from "../custom-fields/custom-fields.component";

import {
  DeletePasskeyDialogComponent,
  DeletePasskeyDialogResult,
} from "./delete-passkey-dialog/delete-passkey-dialog.component";
import { LoginDetailsSectionComponent } from "./login-details-section.component";

// FIXME(https://bitwarden.atlassian.net/browse/CL-764): Migrate to OnPush
// eslint-disable-next-line @angular-eslint/prefer-on-push-component-change-detection
@Component({
  selector: "vault-autofill-options",
  template: "",
})
class MockAutoFillOptionsComponent {}

describe("LoginDetailsSectionComponent", () => {
  let component: LoginDetailsSectionComponent;
  let fixture: ComponentFixture<LoginDetailsSectionComponent>;

  let cipherFormContainer: MockProxy<CipherFormContainer>;
  let generationService: MockProxy<CipherFormGenerationService>;
  let auditService: MockProxy<AuditService>;
  let toastService: MockProxy<ToastService>;
  let totpCaptureService: MockProxy<TotpCaptureService>;
  let i18nService: MockProxy<I18nService>;
  let configService: MockProxy<ConfigService>;
  let dialogService: MockProxy<DialogService>;
  let platformUtilsService: MockProxy<PlatformUtilsService>;

  const collect = jest.fn().mockResolvedValue(null);
  const getInitialCipherView = jest.fn((): any => null);

  beforeEach(async () => {
    getInitialCipherView.mockClear();
    cipherFormContainer = mock<CipherFormContainer>({
      getInitialCipherView,
      formStatusChange$: new BehaviorSubject<"enabled" | "disabled">("enabled"),
      website: "example.com",
    });

    generationService = mock<CipherFormGenerationService>();
    auditService = mock<AuditService>();
    toastService = mock<ToastService>();
    totpCaptureService = mock<TotpCaptureService>();
    i18nService = mock<I18nService>();
    configService = mock<ConfigService>();
    dialogService = mock<DialogService>();
    platformUtilsService = mock<PlatformUtilsService>();
    i18nService.t.mockImplementation((key) => key);
    collect.mockClear();

    await TestBed.configureTestingModule({
      imports: [LoginDetailsSectionComponent],
      providers: [
        { provide: CipherFormContainer, useValue: cipherFormContainer },
        { provide: CipherFormGenerationService, useValue: generationService },
        { provide: AuditService, useValue: auditService },
        { provide: ToastService, useValue: toastService },
        { provide: TotpCaptureService, useValue: totpCaptureService },
        { provide: I18nService, useValue: i18nService },
        { provide: ConfigService, useValue: configService },
        { provide: PlatformUtilsService, useValue: platformUtilsService },
        { provide: EventCollectionService, useValue: { collect } },
      ],
    })
      .overrideProvider(DialogService, { useValue: dialogService })
      .overrideComponent(LoginDetailsSectionComponent, {
        remove: {
          imports: [AutofillOptionsComponent],
        },
        add: {
          imports: [MockAutoFillOptionsComponent],
        },
      })
      .compileComponents();

    fixture = TestBed.createComponent(LoginDetailsSectionComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it("registers 'loginDetailsForm' form with CipherFormContainer", () => {
    expect(cipherFormContainer.registerChildForm).toHaveBeenCalledWith(
      "loginDetails",
      component.loginDetailsForm,
    );
  });

  it("patches 'loginDetailsForm' changes to CipherFormContainer", () => {
    component.loginDetailsForm.patchValue({
      username: "new-username",
      password: "secret-password",
      totp: "123456",
    });

    expect(cipherFormContainer.patchCipher).toHaveBeenCalled();
    const patchFn = cipherFormContainer.patchCipher.mock.lastCall[0];

    const updatedCipher = patchFn(new CipherView());

    expect(updatedCipher.login.username).toBe("new-username");
    expect(updatedCipher.login.password).toBe("secret-password");
    expect(updatedCipher.login.totp).toBe("123456");
  });

  it("disables 'loginDetailsForm' when in partial-edit mode", async () => {
    cipherFormContainer.config.mode = "partial-edit";

    await component.ngOnInit();

    expect(component.loginDetailsForm.disabled).toBe(true);
  });

  it("initializes 'loginDetailsForm' with original cipher view values", async () => {
    getInitialCipherView.mockReturnValueOnce({
      viewPassword: true,
      login: {
        password: "original-password",
        username: "original-username",
        totp: "original-totp",
      },
    });

    component.ngOnInit();

    expect(component.loginDetailsForm.getRawValue()).toEqual({
      username: "original-username",
      secondaryUsername: "",
      password: "original-password",
      totp: "original-totp",
    });
  });

  it("initializes 'loginDetailsForm' with initialValues that override any original cipher view values", async () => {
    getInitialCipherView.mockReturnValueOnce({
      viewPassword: true,
      login: {
        password: "original-password",
        username: "original-username",
        totp: "original-totp",
      },
    });

    cipherFormContainer.config.initialValues = {
      username: "new-username",
      password: "new-password",
    };

    component.ngOnInit();

    expect(component.loginDetailsForm.getRawValue()).toEqual({
      username: "new-username",
      secondaryUsername: "",
      password: "new-password",
      totp: "original-totp",
    });
  });

  describe("viewHiddenFields", () => {
    beforeEach(() => {
      getInitialCipherView.mockReturnValue({
        viewPassword: false,
        login: {
          password: "original-password",
        },
      });
    });

    it("returns value of originalCipher.viewPassword", () => {
      (cipherFormContainer.originalCipherView as CipherView).viewPassword = true;

      expect(component.viewHiddenFields).toBe(true);

      (cipherFormContainer.originalCipherView as CipherView).viewPassword = false;

      expect(component.viewHiddenFields).toBe(false);
    });

    it("returns true when creating a new cipher", () => {
      (cipherFormContainer.originalCipherView as CipherView) = null;

      expect(component.viewHiddenFields).toBe(true);
    });

    it("disables the password and totp fields when passwords are hidden for the original cipher", async () => {
      await component.ngOnInit();

      expect(component.loginDetailsForm.controls.password.disabled).toBe(true);
      expect(component.loginDetailsForm.controls.totp.disabled).toBe(true);
    });

    it("still provides original values for hidden fields when passwords are hidden", async () => {
      await component.ngOnInit();

      component.loginDetailsForm.patchValue({
        username: "new-username",
      });

      expect(cipherFormContainer.patchCipher).toHaveBeenCalled();
      const patchFn = cipherFormContainer.patchCipher.mock.lastCall[0];

      const updatedCipher = patchFn(new CipherView());

      expect(updatedCipher.login.username).toBe("new-username");
      expect(updatedCipher.login.password).toBe("original-password");
    });
  });

  describe("secondary username", () => {
    let current: CipherView;

    beforeEach(() => {
      current = new CipherView();
      current.type = CipherType.Login;
      current.login.username = "primary";
      current.fields = [Object.assign(new FieldView(), { name: "Account ID", value: "1234" })];
      cipherFormContainer.config.cipherType = CipherType.Login;
      cipherFormContainer.patchCipher.mockImplementation((patch) => {
        current = patch(current);
      });
    });

    it("adds and removes the optional field, keeping focus and the primary username", () => {
      fixture.nativeElement.querySelector('[data-testid="add-secondary-username"]').click();
      const input = fixture.nativeElement.querySelector('[data-testid="secondary-username"]');
      expect(document.activeElement).toBe(input);
      input.value = "secondary";
      input.dispatchEvent(new Event("input"));
      expect(getSecondaryUsernameField(current)?.value).toBe("secondary");
      fixture.nativeElement.querySelector('[data-testid="remove-secondary-username"]').click();
      expect(document.activeElement).toBe(
        fixture.nativeElement.querySelector('[data-testid="add-secondary-username"]'),
      );
      expect(getSecondaryUsernameField(current)).toBeUndefined();
      expect(current.fields).toHaveLength(1);
      expect(current.login.username).toBe(component.loginDetailsForm.controls.username.value);
    });

    it("restores an existing secondary username and preserves it while other custom fields change", () => {
      setSecondaryUsername(current, "secondary");
      getInitialCipherView.mockReturnValue(
        CipherView.fromJSON(JSON.parse(JSON.stringify(current))),
      );
      component.ngOnInit();
      fixture.detectChanges();
      expect(component.loginDetailsForm.controls.secondaryUsername.value).toBe("secondary");
      expect(fixture.nativeElement.querySelector('[data-testid="secondary-username"]').value).toBe(
        "secondary",
      );
      const customFixture = TestBed.createComponent(CustomFieldsComponent);
      customFixture.detectChanges();
      const custom = customFixture.componentInstance;
      expect(custom.fields.length).toBe(1);
      custom.fields.at(0).patchValue({ value: "5678" });
      component.loginDetailsForm.controls.secondaryUsername.setValue("updated-secondary");
      custom.addField(FieldType.Text, "Another field");
      custom.fields.at(1).patchValue({ value: "another value" });
      expect(current.fields?.map((field) => [field.name, field.value])).toEqual([
        ["Account ID", "5678"],
        ["Secondary username", "updated-secondary"],
        ["Another field", "another value"],
      ]);
      expect(current.login.username).toBe("primary");
      component.removeSecondaryUsername();
      custom.fields.at(0).patchValue({ value: "latest" });
      expect(getSecondaryUsernameField(current)).toBeUndefined();
      expect(current.fields).toHaveLength(2);
      customFixture.destroy();
    });

    it("disables the secondary username and its actions in partial-edit mode", () => {
      setSecondaryUsername(current, "secondary");
      getInitialCipherView.mockReturnValue(current);
      cipherFormContainer.config.mode = "partial-edit";
      component.ngOnInit();
      fixture.detectChanges();
      expect(
        fixture.nativeElement.querySelector('[data-testid="secondary-username"]').disabled,
      ).toBe(true);
      expect(
        fixture.nativeElement.querySelector('[data-testid="remove-secondary-username"]'),
      ).toBeNull();
      component.removeSecondaryUsername();
      expect(getSecondaryUsernameField(current)?.value).toBe("secondary");
    });

    it("preserves custom field order while initializing both editor sections", () => {
      current.fields!.push(Object.assign(new FieldView(), { name: "Other ID", value: "5678" }));
      setSecondaryUsername(current, "secondary");
      current.fields!.push(Object.assign(new FieldView(), { name: "Last ID", value: "9012" }));
      const names = current.fields!.map((field) => field.name);
      getInitialCipherView.mockReturnValue(
        CipherView.fromJSON(JSON.parse(JSON.stringify(current))),
      );
      component.ngOnInit();
      const customFixture = TestBed.createComponent(CustomFieldsComponent);
      customFixture.detectChanges();
      expect(current.fields!.map((field) => field.name)).toEqual(names);
      customFixture.destroy();
    });
  });

  describe("username", () => {
    const getGenerateUsernameBtn = () =>
      fixture.nativeElement.querySelector("button[data-testid='generate-username-button']");

    it("should show generate username button when editable", () => {
      expect(getGenerateUsernameBtn()).not.toBeNull();
    });

    it("should hide generate username button when not editable", fakeAsync(() => {
      component.loginDetailsForm.controls.username.disable();
      fixture.detectChanges();
      expect(getGenerateUsernameBtn()).toBeNull();
    }));

    it("should generate a username when the generate username button is clicked", fakeAsync(() => {
      generationService.generateUsername.mockResolvedValue("generated-username");

      getGenerateUsernameBtn().click();

      tick();

      expect(component.loginDetailsForm.controls.username.value).toEqual("generated-username");
    }));

    it("should not replace an existing username if generation returns null", fakeAsync(() => {
      generationService.generateUsername.mockResolvedValue(null);

      getGenerateUsernameBtn().click();

      tick();

      const usernameSpy = jest.spyOn(component.loginDetailsForm.controls.username, "patchValue");

      expect(usernameSpy).not.toHaveBeenCalled();
    }));
  });

  describe("password", () => {
    beforeEach(() => {
      getInitialCipherView.mockReturnValue(null);
    });

    const getGeneratePasswordBtn = () =>
      fixture.nativeElement.querySelector("button[data-testid='generate-password-button']");

    const getCheckPasswordBtn = () =>
      fixture.nativeElement.querySelector("button[data-testid='check-password-button']");

    const getTogglePasswordVisibilityBtn = () =>
      fixture.nativeElement.querySelector("button[data-testid='toggle-password-visibility']");

    it("should show the password visibility toggle button based on viewHiddenFields", () => {
      jest.spyOn(component, "viewHiddenFields", "get").mockReturnValue(true);
      fixture.detectChanges();
      expect(getTogglePasswordVisibilityBtn()).not.toBeNull();

      jest.spyOn(component, "viewHiddenFields", "get").mockReturnValue(false);
      fixture.detectChanges();
      expect(getTogglePasswordVisibilityBtn()).toBeNull();
    });

    it("reveals the password below the input and logs only when revealing", async () => {
      cipherFormContainer.config.mode = "edit";
      cipherFormContainer.config.originalCipher = {
        id: "111-222-333",
        organizationId: "333-444-555",
      } as Cipher;
      jest.spyOn(component, "viewHiddenFields", "get").mockReturnValue(true);
      fixture.detectChanges();

      const button = getTogglePasswordVisibilityBtn();
      expect(button.closest("bit-form-field")).toBeNull();
      await component.togglePasswordVisibility();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[formControlName="password"]').type).toBe("text");
      expect(button.getAttribute("aria-pressed")).toBe("true");

      expect(collect).toHaveBeenCalledWith(
        EventType.Cipher_ClientToggledPasswordVisible,
        "111-222-333",
        false,
        "333-444-555",
      );

      await component.togglePasswordVisibility();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[formControlName="password"]').type).toBe(
        "password",
      );

      expect(collect).toHaveBeenCalledTimes(1);
    });

    describe("password generation", () => {
      it("should show generate password button when editable", () => {
        expect(getGeneratePasswordBtn()).not.toBeNull();
      });

      it("should hide generate password button when not editable", fakeAsync(() => {
        component.loginDetailsForm.controls.password.disable();
        fixture.detectChanges();

        expect(getGeneratePasswordBtn()).toBeNull();
      }));

      it("should generate a password when the generate password button is clicked", fakeAsync(() => {
        generationService.generatePassword.mockResolvedValue("generated-password");

        getGeneratePasswordBtn().click();

        tick();

        expect(component.loginDetailsForm.controls.password.value).toEqual("generated-password");
      }));

      it("should not replace an existing password if generation returns null", fakeAsync(() => {
        generationService.generatePassword.mockResolvedValue(null);

        getGeneratePasswordBtn().click();

        tick();

        const passwordSpy = jest.spyOn(component.loginDetailsForm.controls.password, "patchValue");

        expect(passwordSpy).not.toHaveBeenCalled();
      }));
    });

    describe("in-place password generation", () => {
      const inlineButton = () =>
        fixture.nativeElement.querySelector('[data-testid="generate-password-in-place-button"]');

      it("places the full generator outside the password field", () => {
        expect(getGeneratePasswordBtn().closest("bit-form-field")).toBeNull();
        expect(inlineButton().closest("bit-form-field")).not.toBeNull();
      });

      it("offers a labelled copy action for the current generated password", fakeAsync(() => {
        jest.spyOn(component, "viewHiddenFields", "get").mockReturnValue(true);
        expect(
          fixture.nativeElement.querySelector('[data-testid="copy-new-password-button"]'),
        ).toBeNull();
        generationService.generatePasswordInPlace!.mockResolvedValue("inline-password");
        inlineButton().click();
        tick();
        fixture.detectChanges();
        const copy = fixture.nativeElement.querySelector(
          '[data-testid="copy-new-password-button"]',
        );
        expect(copy.textContent).toContain("copyNewPassword");
        copy.click();
        expect(platformUtilsService.copyToClipboard).toHaveBeenCalledWith("inline-password");
        component.loginDetailsForm.controls.password.setValue("edited-password");
        fixture.detectChanges();
        copy.click();
        expect(platformUtilsService.copyToClipboard).toHaveBeenLastCalledWith("edited-password");
        jest.spyOn(component, "viewHiddenFields", "get").mockReturnValue(false);
        fixture.detectChanges();
        expect(
          fixture.nativeElement.querySelector('[data-testid="copy-new-password-button"]'),
        ).toBeNull();
        jest.spyOn(component, "viewHiddenFields", "get").mockReturnValue(true);
        component.loginDetailsForm.controls.password.disable();
        fixture.detectChanges();
        expect(
          fixture.nativeElement.querySelector('[data-testid="copy-new-password-button"]'),
        ).toBeNull();
      }));

      it("fills the password directly and preserves the existing generator action", fakeAsync(() => {
        generationService.generatePasswordInPlace!.mockResolvedValue("inline-password");
        inlineButton().click();
        tick();
        expect(component.loginDetailsForm.controls.password.value).toBe("inline-password");
        expect(component.loginDetailsForm.controls.password.dirty).toBe(true);
        expect(component.newPasswordGenerated).toBe(true);
        expect(generationService.generatePassword).not.toHaveBeenCalled();
        generationService.generatePassword.mockResolvedValue("dialog-password");
        getGeneratePasswordBtn().click();
        tick();
        expect(generationService.generatePassword).toHaveBeenCalledTimes(1);
        expect(component.loginDetailsForm.controls.password.value).toBe("dialog-password");
      }));

      it("hides the inline action when the password cannot be edited", () => {
        component.loginDetailsForm.controls.password.disable();
        fixture.detectChanges();
        expect(inlineButton()).toBeNull();
      });

      it("retains the password if generation returns no value", async () => {
        component.loginDetailsForm.controls.password.setValue("existing-password");
        generationService.generatePasswordInPlace!.mockResolvedValue(null);
        await component.generatePasswordInPlace();
        expect(component.loginDetailsForm.controls.password.value).toBe("existing-password");
      });

      it("retains the password if generation fails", async () => {
        component.loginDetailsForm.controls.password.setValue("existing-password");
        generationService.generatePasswordInPlace!.mockRejectedValue(
          new Error("generation failed"),
        );
        await expect(component.generatePasswordInPlace()).rejects.toThrow("generation failed");
        expect(component.loginDetailsForm.controls.password.value).toBe("existing-password");
      });

      it("does not replace the field if it becomes disabled during generation", async () => {
        generationService.generatePasswordInPlace!.mockImplementation(async () => {
          component.loginDetailsForm.controls.password.disable();
          return "generated-password";
        });
        component.loginDetailsForm.controls.password.setValue("existing-password");
        await component.generatePasswordInPlace();
        expect(component.loginDetailsForm.controls.password.value).toBe("existing-password");
      });
    });

    describe("password checking", () => {
      it("places the labelled breach check outside the password field", () => {
        component.loginDetailsForm.controls.password.setValue("password");
        fixture.detectChanges();
        expect(getCheckPasswordBtn().closest("bit-form-field")).toBeNull();
        expect(getCheckPasswordBtn().textContent).toContain("checkPassword");
      });
      it("should show the password check button when a password is present and editable", () => {
        component.loginDetailsForm.controls.password.setValue("password");
        fixture.detectChanges();
        expect(getCheckPasswordBtn()).not.toBeNull();
      });

      it("should hide the password check button when the password is missing", () => {
        component.loginDetailsForm.controls.password.setValue(null);
        fixture.detectChanges();
        expect(getCheckPasswordBtn()).toBeNull();
      });

      it("should hide the password check button when the password is not editable", () => {
        component.loginDetailsForm.controls.password.disable();
        fixture.detectChanges();
        expect(getCheckPasswordBtn()).toBeNull();
      });

      it("should call checkPassword when the password check button is clicked", fakeAsync(() => {
        component.checkPassword = jest.fn();
        component.loginDetailsForm.controls.password.setValue("password");

        fixture.detectChanges();

        getCheckPasswordBtn().click();

        tick();

        expect(component.checkPassword).toHaveBeenCalled();
      }));

      describe("checkPassword", () => {
        it("should not call the audit service when the password is empty", async () => {
          component.loginDetailsForm.controls.password.setValue(null);

          await component.checkPassword();

          expect(auditService.passwordLeaked).not.toHaveBeenCalled();
          expect(toastService.showToast).not.toHaveBeenCalled();
        });

        it("should show a warning toast when the password has been exposed in a data breach", async () => {
          component.loginDetailsForm.controls.password.setValue("password");
          auditService.passwordLeaked.mockResolvedValue(1);
          i18nService.t.mockReturnValue("passwordExposedMsg");

          await component.checkPassword();

          expect(auditService.passwordLeaked).toHaveBeenCalledWith("password");
          expect(toastService.showToast).toHaveBeenCalledWith({
            variant: "warning",
            title: null,
            message: "passwordExposedMsg",
          });
          expect(i18nService.t).toHaveBeenCalledWith("passwordExposed", "1");
        });

        it("should show a success toast when the password has not been exposed in a data breach", async () => {
          component.loginDetailsForm.controls.password.setValue("password");
          auditService.passwordLeaked.mockResolvedValue(0);
          i18nService.t.mockReturnValue("passwordSafeMsg");

          await component.checkPassword();

          expect(auditService.passwordLeaked).toHaveBeenCalledWith("password");
          expect(toastService.showToast).toHaveBeenCalledWith({
            variant: "success",
            title: null,
            message: "passwordSafeMsg",
          });
          expect(i18nService.t).toHaveBeenCalledWith("passwordSafe");
        });
      });
    });
  });

  describe("totp", () => {
    const getToggleTotpVisibilityBtn = () =>
      fixture.nativeElement.querySelector("button[data-testid='toggle-totp-visibility']");

    const getCaptureTotpBtn = () =>
      fixture.nativeElement.querySelector("button[data-testid='capture-totp-button']");

    it("should show the totp visibility toggle button based on viewHiddenFields", () => {
      jest.spyOn(component, "viewHiddenFields", "get").mockReturnValue(true);
      fixture.detectChanges();
      expect(getToggleTotpVisibilityBtn()).not.toBeNull();

      jest.spyOn(component, "viewHiddenFields", "get").mockReturnValue(false);
      fixture.detectChanges();
      expect(getToggleTotpVisibilityBtn()).toBeNull();
    });

    it("should show the totp capture button based on canCaptureTotp", () => {
      jest.spyOn(component, "canCaptureTotp", "get").mockReturnValue(true);
      fixture.detectChanges();
      expect(getCaptureTotpBtn()).not.toBeNull();

      jest.spyOn(component, "canCaptureTotp", "get").mockReturnValue(false);
      fixture.detectChanges();
      expect(getCaptureTotpBtn()).toBeNull();
    });

    it("should call captureTotp when the capture totp button is clicked", fakeAsync(() => {
      jest.spyOn(component, "canCaptureTotp", "get").mockReturnValue(true);
      component.captureTotp = jest.fn();
      fixture.detectChanges();

      getCaptureTotpBtn().click();

      tick();

      expect(component.captureTotp).toHaveBeenCalled();
    }));

    describe("canCaptureTotp", () => {
      it("should return true when totpCaptureService is present and totpCaptureService.canCaptureTotp is true and totp is editable", () => {
        jest.spyOn(component, "canCaptureTotp", "get").mockReturnValue(true);
        component.loginDetailsForm.controls.totp.enable();
        expect(component.canCaptureTotp).toBe(true);
      });

      it("should return false when totpCaptureService is missing", () => {
        (component as any).totpCaptureService = null;
        expect(component.canCaptureTotp).toBe(false);
      });

      it("should return false when totp is disabled", () => {
        component.loginDetailsForm.controls.totp.disable();
        expect(component.canCaptureTotp).toBe(false);
      });
    });

    describe("captureTotp", () => {
      it("should not call totpCaptureService.captureTotpSecret when canCaptureTotp is false", async () => {
        jest.spyOn(component, "canCaptureTotp", "get").mockReturnValue(false);
        await component.captureTotp();
        expect(totpCaptureService.captureTotpSecret).not.toHaveBeenCalled();
      });

      it("should patch the totp value when totpCaptureService.captureTotpSecret returns a value", async () => {
        jest.spyOn(component, "canCaptureTotp", "get").mockReturnValue(true);
        totpCaptureService.captureTotpSecret.mockResolvedValue("some-totp-secret");
        i18nService.t.mockReturnValue("totpCaptureSuccessMsg");

        await component.captureTotp();

        expect(component.loginDetailsForm.controls.totp.value).toBe("some-totp-secret");
        expect(toastService.showToast).toHaveBeenCalledWith({
          variant: "success",
          title: null,
          message: "totpCaptureSuccessMsg",
        });
      });

      it("should show an error toast when totpCaptureService.captureTotpSecret throws", async () => {
        jest.spyOn(component, "canCaptureTotp", "get").mockReturnValue(true);
        totpCaptureService.captureTotpSecret.mockRejectedValue(new Error());
        i18nService.t.mockReturnValueOnce("errorOccurredMsg");
        i18nService.t.mockReturnValueOnce("totpCaptureErrorMsg");

        const totpSpy = jest.spyOn(component.loginDetailsForm.controls.totp, "patchValue");

        await component.captureTotp();

        expect(totpSpy).not.toHaveBeenCalled();
        expect(toastService.showToast).toHaveBeenCalledWith({
          variant: "error",
          title: "errorOccurredMsg",
          message: "totpCaptureErrorMsg",
        });
      });
    });
  });

  describe("passkeys", () => {
    const passkeyDate = new Date();
    const dateSpy = jest
      .spyOn(DatePipe.prototype, "transform")
      .mockReturnValue(passkeyDate.toString());

    const getRemovePasskeyBtn = () =>
      fixture.nativeElement.querySelector("button[data-testid='remove-passkey-button']");

    const getPasskeyField = () =>
      fixture.nativeElement.querySelector("input[data-testid='passkey-field']");

    beforeEach(() => {
      getInitialCipherView.mockReturnValue({
        login: Object.assign(new LoginView(), {
          fido2Credentials: [{ creationDate: passkeyDate } as Fido2CredentialView],
        }),
      });

      fixture = TestBed.createComponent(LoginDetailsSectionComponent);
      component = fixture.componentInstance;

      jest.spyOn(component, "viewHiddenFields", "get").mockReturnValue(true);
    });

    it("renders the passkey field when available", () => {
      i18nService.t.mockReturnValue("Created");

      fixture.detectChanges();

      const passkeyField = getPasskeyField();

      expect(passkeyField).not.toBeNull();
      expect(dateSpy).toHaveBeenLastCalledWith(passkeyDate, "short");
      expect(passkeyField.value).toBe("Created " + passkeyDate.toString());
    });

    it("renders the passkey remove button when editable", () => {
      fixture.detectChanges();

      expect(getRemovePasskeyBtn()).not.toBeNull();
    });

    it("does not render the passkey remove button when not editable", () => {
      cipherFormContainer.config.mode = "partial-edit";

      fixture.detectChanges();

      expect(getRemovePasskeyBtn()).toBeNull();
    });

    it("does not render the passkey remove button when viewHiddenFields is false", () => {
      jest.spyOn(component, "viewHiddenFields", "get").mockReturnValue(false);

      fixture.detectChanges();

      expect(getRemovePasskeyBtn()).toBeNull();
    });

    it("hides the passkey field when missing a passkey", () => {
      getInitialCipherView.mockReturnValueOnce({
        login: Object.assign(new LoginView(), {
          fido2Credentials: [],
        }),
      });

      fixture.detectChanges();

      expect(getPasskeyField()).toBeNull();
    });

    it("should remove the passkey when the user confirms the dialog", fakeAsync(() => {
      dialogService.open.mockReturnValue({
        closed: of(DeletePasskeyDialogResult.Delete),
      } as DialogRef<DeletePasskeyDialogResult>);
      fixture.detectChanges();

      getRemovePasskeyBtn().click();

      tick();

      expect(dialogService.open).toHaveBeenCalledWith(DeletePasskeyDialogComponent, {
        positionStrategy: expect.any(CenterPositionStrategy),
      });
      expect(cipherFormContainer.patchCipher).toHaveBeenCalled();
      const patchFn = cipherFormContainer.patchCipher.mock.lastCall[0];

      const updatedCipher = patchFn(new CipherView());

      expect(updatedCipher.login.fido2Credentials).toBeNull();
      expect(component.hasPasskey).toBe(false);
    }));

    it("should not remove the passkey when the user cancels the dialog", fakeAsync(() => {
      dialogService.open.mockReturnValue({
        closed: of(DeletePasskeyDialogResult.Cancel),
      } as DialogRef<DeletePasskeyDialogResult>);
      fixture.detectChanges();
      cipherFormContainer.patchCipher.mockClear();

      getRemovePasskeyBtn().click();

      tick();

      expect(cipherFormContainer.patchCipher).not.toHaveBeenCalled();
      expect(component.hasPasskey).toBe(true);
    }));
  });
});
