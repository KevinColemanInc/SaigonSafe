// FIXME: Update this file to be type safe and remove this and next line
// @ts-strict-ignore
import {
  AfterViewChecked,
  AfterViewInit,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  EventEmitter,
  forwardRef,
  inject,
  Input,
  OnChanges,
  OnInit,
  Output,
  ViewChild,
} from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import {
  AbstractControl,
  FormArray,
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
} from "@angular/forms";
import {
  BehaviorSubject,
  debounceTime,
  firstValueFrom,
  Subject,
  Subscription,
  switchMap,
} from "rxjs";

import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { getUserId } from "@bitwarden/common/auth/services/account.service";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { CipherArchiveService } from "@bitwarden/common/vault/abstractions/cipher-archive.service";
import { RestrictedCipherWriteError } from "@bitwarden/common/vault/abstractions/cipher.service";
import { CipherType, SecureNoteType } from "@bitwarden/common/vault/enums";
import { CipherView } from "@bitwarden/common/vault/models/view/cipher.view";
import {
  AsyncActionsModule,
  BitSubmitDirective,
  ButtonComponent,
  FormFieldModule,
  ItemModule,
  SelectModule,
  ToastService,
  TypographyModule,
} from "@bitwarden/components";

import { getOtherCustomFields, getSecondaryUsernameField } from "../../utils/secondary-username";
import { CipherFormConfig } from "../abstractions/cipher-form-config.service";
import { CipherFormService } from "../abstractions/cipher-form.service";
import { CipherForm, CipherFormContainer } from "../cipher-form-container";
import { CipherFormCacheService } from "../services/default-cipher-form-cache.service";

import { AdditionalOptionsSectionComponent } from "./additional-options/additional-options-section.component";
import { BankAccountSectionComponent } from "./bank-account-section/bank-account-section.component";
import { CardDetailsSectionComponent } from "./card-details-section/card-details-section.component";
import { DriversLicenseSectionComponent } from "./drivers-license-section/drivers-license-section.component";
import { IdentitySectionComponent } from "./identity/identity.component";
import { ItemDetailsSectionComponent } from "./item-details/item-details-section.component";
import { LoginDetailsSectionComponent } from "./login-details-section/login-details-section.component";
import { NewItemNudgeComponent } from "./new-item-nudge/new-item-nudge.component";
import { PassportSectionComponent } from "./passport-section/passport-section.component";
import { SshKeySectionComponent } from "./sshkey-section/sshkey-section.component";

// FIXME(https://bitwarden.atlassian.net/browse/CL-764): Migrate to OnPush
// eslint-disable-next-line @angular-eslint/prefer-on-push-component-change-detection
@Component({
  selector: "vault-cipher-form",
  templateUrl: "./cipher-form.component.html",
  providers: [
    {
      provide: CipherFormContainer,
      useExisting: forwardRef(() => CipherFormComponent),
    },
    {
      provide: CipherFormCacheService,
    },
  ],
  imports: [
    AsyncActionsModule,
    TypographyModule,
    ItemModule,
    FormFieldModule,
    ReactiveFormsModule,
    SelectModule,
    ItemDetailsSectionComponent,
    CardDetailsSectionComponent,
    IdentitySectionComponent,
    SshKeySectionComponent,
    BankAccountSectionComponent,
    DriversLicenseSectionComponent,
    PassportSectionComponent,
    AdditionalOptionsSectionComponent,
    LoginDetailsSectionComponent,
    NewItemNudgeComponent,
  ],
})
export class CipherFormComponent
  implements AfterViewChecked, AfterViewInit, OnInit, OnChanges, CipherFormContainer
{
  // FIXME(https://bitwarden.atlassian.net/browse/CL-903): Migrate to Signals
  // eslint-disable-next-line @angular-eslint/prefer-signals
  @ViewChild(BitSubmitDirective)
  private bitSubmit: BitSubmitDirective;
  private destroyRef = inject(DestroyRef);
  private _firstInitialized = false;
  private autoSaveChanges = new Subject<void>();
  private formChangesSubscription?: Subscription;
  private saveInFlight?: Promise<void>;
  private readyForAutoSave = false;
  private editRevision = 0;
  private savedRevision = 0;
  private lastSavedCipher: CipherView | null = null;
  private discarded = false;
  private autoSavePaused = false;

  // FIXME(https://bitwarden.atlassian.net/browse/CL-903): Migrate to Signals
  // eslint-disable-next-line @angular-eslint/prefer-signals
  @Input() autoSaveEnabled = false;

  autoSaveStatus:
    | ""
    | "autoSavePending"
    | "autoSaveSaving"
    | "autoSaveSaved"
    | "autoSaveFailed"
    | "passwordChangesRequireSave" = "";

  /** Password replacements must be explicitly saved, including restored draft edits. */
  get hasUnsavedPasswordChanges(): boolean {
    return (
      this.config?.mode === "edit" &&
      this.updatedCipherView?.type === CipherType.Login &&
      (this.updatedCipherView.login?.password ?? "") !==
        (this.lastSavedCipher?.login?.password ?? "")
    );
  }

  get hasUnsavedLoginChanges(): boolean {
    return (
      ["edit", "partial-edit"].includes(this.config?.mode) &&
      this.updatedCipherView?.type === CipherType.Login &&
      this.changedLoginFieldNames.length > 0
    );
  }

  /** Labels only: never include field values in a discard warning. */
  get changedLoginFieldNames(): string[] {
    const before = this.lastSavedCipher;
    const after = this.updatedCipherView;
    if (!before || !after) {
      return [];
    }
    const uris = (cipher: CipherView) =>
      (cipher.login?.uris ?? [])
        .filter((entry) => entry.uri)
        .map((entry) => ({ uri: entry.uri, match: entry.match ?? null }));
    const fields: [string, unknown, unknown][] = [
      ["name", before.name, after.name],
      ["username", before.login?.username, after.login?.username],
      [
        "secondaryUsername",
        getSecondaryUsernameField(before)?.value,
        getSecondaryUsernameField(after)?.value,
      ],
      ["password", before.login?.password, after.login?.password],
      ["authenticatorKey", before.login?.totp, after.login?.totp],
      ["typePasskey", before.login?.fido2Credentials ?? [], after.login?.fido2Credentials ?? []],
      ["uri", uris(before), uris(after)],
      ["autoFillOnPageLoad", before.login?.autofillOnPageLoad, after.login?.autofillOnPageLoad],
      [
        "httpAuthenticationSettingLabel",
        !!before.login?.httpAuthenticationEnabled,
        !!after.login?.httpAuthenticationEnabled,
      ],
      ["notes", before.notes, after.notes],
      ["passwordPrompt", before.reprompt, after.reprompt],
      ["favorite", before.favorite, after.favorite],
      ["folder", before.folderId, after.folderId],
      ["ownership", before.organizationId, after.organizationId],
      [
        "collections",
        [...(before.collectionIds ?? [])].sort(),
        [...(after.collectionIds ?? [])].sort(),
      ],
      ["customFields", getOtherCustomFields(before), getOtherCustomFields(after)],
    ];
    return fields
      .filter(
        ([, previous, current]) => JSON.stringify(previous ?? "") !== JSON.stringify(current ?? ""),
      )
      .map(([label]) => this.i18nService.t(label));
  }

  /** Stop queued saves and clear the draft only after the user confirms discarding. */
  async discardChanges(): Promise<void> {
    this.discarded = true;
    await this.waitForPendingSave();
    this.cipherFormCacheService.clearCache();
  }

  pauseAutoSave(): void {
    this.autoSavePaused = true;
  }

  resumeAutoSave(): void {
    this.autoSavePaused = false;
    if (!this.discarded && this.editRevision !== this.savedRevision) {
      this.autoSaveChanges.next();
    }
  }

  /** Rebuild child sections so arrays, passkeys, visibility, and hints all reset together. */
  async undoChanges(): Promise<void> {
    await this.waitForPendingSave();
    if (!this.lastSavedCipher) {
      return;
    }
    const savedCipher = CipherView.fromJSON(JSON.parse(JSON.stringify(this.lastSavedCipher)));
    this.cipherFormCacheService.clearCache();
    // Overlay prefills are draft edits too; do not reapply them after Undo.
    this.config = { ...this.config, initialValues: undefined };
    await this.init(savedCipher);
  }

  /** Let an earlier write settle before describing which edits would be lost. */
  async waitForPendingSave(): Promise<void> {
    try {
      await this.saveInFlight;
    } catch {
      // A failed earlier autosave must not prevent discarding the unsaved draft.
    }
  }

  /**
   * The form ID to use for the form. Used to connect it to a submit button.
   */
  // FIXME(https://bitwarden.atlassian.net/browse/CL-903): Migrate to Signals
  // eslint-disable-next-line @angular-eslint/prefer-signals
  @Input({ required: true }) formId: string;

  /**
   * The configuration for the add/edit form. Used to determine which controls are shown and what values are available.
   */
  // FIXME(https://bitwarden.atlassian.net/browse/CL-903): Migrate to Signals
  // eslint-disable-next-line @angular-eslint/prefer-signals
  @Input({ required: true }) config: CipherFormConfig;

  /**
   * Optional submit button that will be disabled or marked as loading when the form is submitting.
   */
  // FIXME(https://bitwarden.atlassian.net/browse/CL-903): Migrate to Signals
  // eslint-disable-next-line @angular-eslint/prefer-signals
  @Input()
  submitBtn?: ButtonComponent;

  /**
   * Optional function to call before submitting the form. If the function returns false, the form will not be submitted.
   */
  // FIXME(https://bitwarden.atlassian.net/browse/CL-903): Migrate to Signals
  // eslint-disable-next-line @angular-eslint/prefer-signals
  @Input()
  beforeSubmit: () => Promise<boolean>;

  /**
   * Event emitted when the cipher is saved successfully.
   */
  // FIXME(https://bitwarden.atlassian.net/browse/CL-903): Migrate to Signals
  // eslint-disable-next-line @angular-eslint/prefer-output-emitter-ref
  @Output() cipherSaved = new EventEmitter<CipherView>();

  private formReadySubject = new Subject<void>();

  // FIXME(https://bitwarden.atlassian.net/browse/CL-903): Migrate to Signals
  // eslint-disable-next-line @angular-eslint/prefer-output-emitter-ref
  @Output() formReady = this.formReadySubject.asObservable();

  /**
   * Emitted when the form is enabled
   */
  private formStatusChangeSubject = new BehaviorSubject<"enabled" | "disabled" | null>(null);
  // FIXME(https://bitwarden.atlassian.net/browse/CL-903): Migrate to Signals
  // eslint-disable-next-line @angular-eslint/prefer-output-emitter-ref
  @Output() formStatusChange$ = this.formStatusChangeSubject.asObservable();

  /**
   * The original cipher being edited or cloned. Null for add mode.
   */
  originalCipherView: CipherView | null;

  /**
   * The form group for the cipher. Starts empty and is populated by child components via the `registerChildForm` method.
   * @protected
   */
  protected cipherForm = this.formBuilder.group<CipherForm>({});

  /**
   * The value of the updated cipher. Starts as a new cipher (or clone of originalCipher) and is updated
   * by child components via the `patchCipher` method.
   * @protected
   */
  protected updatedCipherView: CipherView | null;

  get website(): string | null {
    return this.updatedCipherView?.login?.uris?.[0]?.uri ?? null;
  }

  protected loading: boolean = true;

  CipherType = CipherType;

  ngAfterViewChecked(): void {
    // Child forms have finished their initial prefill by the end of this view check.
    this.readyForAutoSave = !this.loading;
  }

  ngAfterViewInit(): void {
    if (this.submitBtn) {
      this.bitSubmit.loading$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((loading) => {
        this.submitBtn.loading.set(loading);
      });

      this.bitSubmit.disabled$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((disabled) => {
        this.submitBtn.disabled.set(disabled);
      });
    }
  }

  disableFormFields(): void {
    this.cipherForm.disable({ emitEvent: false });
    this.formStatusChangeSubject.next("disabled");
  }

  /**
   * Enables the form, only when it is currently disabled.
   * Child forms could have disabled some of their controls based on
   * other factors. Enabling the form from this level should only occur
   * when the form was disabled at this level.
   */
  enableFormFields(): void {
    if (this.formStatusChangeSubject.getValue() === "disabled") {
      this.cipherForm.enable({ emitEvent: false });
      this.formStatusChangeSubject.next("enabled");
    }
  }

  /**
   * Registers a child form group with the parent form group. Used by child components to add their form groups to
   * the parent form for validation.
   * @param name - The name of the form group.
   * @param group - The form group to add.
   */
  registerChildForm<K extends keyof CipherForm>(
    name: K,
    group: Exclude<CipherForm[K], undefined>,
  ): void {
    this.cipherForm.setControl(name, group);
  }

  /**
   * Method to update the cipherView with the new values. This method should be called by the child form components
   * @param updateFn - A function that takes the current cipherView and returns the updated cipherView
   */
  patchCipher(updateFn: (current: CipherView) => CipherView): void {
    this.updatedCipherView = updateFn(this.updatedCipherView);
    // Cache the updated cipher
    this.cipherFormCacheService.cacheCipherView(this.updatedCipherView);
  }

  /**
   * Return initial values for given keys of a cipher
   */
  getInitialCipherView(): CipherView {
    const cachedCipherView = this.cipherFormCacheService.getCachedCipherView();

    if (cachedCipherView && this.initializedWithCachedCipher()) {
      return cachedCipherView;
    }

    return this.originalCipherView;
  }

  /** */
  initializedWithCachedCipher(): boolean {
    return this.cipherFormCacheService.initializedWithValue;
  }

  /**
   * We need to re-initialize the form when the config is updated.
   */
  async ngOnChanges() {
    // Avoid re-initializing the form on the first change detection cycle.
    if (this._firstInitialized) {
      await this.init();
    }
  }

  async ngOnInit() {
    await this.init();
    this._firstInitialized = true;
  }

  async init(restoredCipher?: CipherView) {
    this.formChangesSubscription?.unsubscribe();
    this.readyForAutoSave = false;
    this.autoSaveStatus = "";
    this.editRevision = this.savedRevision = 0;
    this.lastSavedCipher = null;
    this.discarded = false;
    this.loading = true;

    // Force change detection so that all child components are destroyed and re-created
    this.changeDetectorRef.detectChanges();

    this.updatedCipherView = new CipherView();
    this.originalCipherView = null;
    this.cipherForm = this.formBuilder.group<CipherForm>({});

    if (this.config == null) {
      return;
    }

    if (this.config.mode !== "add") {
      if (this.config.originalCipher == null) {
        throw new Error("Original cipher is required for edit or clone mode");
      }

      this.originalCipherView = restoredCipher
        ? CipherView.fromJSON(JSON.parse(JSON.stringify(restoredCipher)))
        : await this.addEditFormService.decryptCipher(this.config.originalCipher);

      // decryptCipher again to ensure we have a separate instance of CipherView
      this.updatedCipherView = restoredCipher
        ? CipherView.fromJSON(JSON.parse(JSON.stringify(restoredCipher)))
        : await this.addEditFormService.decryptCipher(this.config.originalCipher);

      if (this.config.mode === "clone") {
        this.updatedCipherView.id = null;
        // Ensure the cloned cipher generates a new cipher key
        this.updatedCipherView.key = undefined;
        // Cloning attachments is not supported
        this.updatedCipherView.attachments = [];

        if (this.updatedCipherView.login) {
          this.updatedCipherView.login.fido2Credentials = null;
        }
      }
    } else {
      this.updatedCipherView.type = this.config.cipherType;

      if (this.config.cipherType === CipherType.SecureNote) {
        this.updatedCipherView.secureNote.type = SecureNoteType.Generic;
      }
    }

    this.lastSavedCipher = CipherView.fromJSON(JSON.parse(JSON.stringify(this.updatedCipherView)));
    this.setInitialCipherFromCache();

    this.formChangesSubscription = this.cipherForm.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        // Ignore initial prefill, but include edits from generators and custom-field dialogs.
        if (!this.autoSaveEnabled || this.config.mode !== "edit" || !this.readyForAutoSave) {
          return;
        }
        this.editRevision++;
        this.autoSaveStatus = this.hasUnsavedPasswordChanges
          ? "passwordChangesRequireSave"
          : "autoSavePending";
        this.autoSaveChanges.next();
      });
    this.loading = false;
    this.formReadySubject.next();
  }

  /**
   * Updates `updatedCipherView` based on the value from the cache.
   */
  setInitialCipherFromCache() {
    // If we are coming from the overlay/popup flow clear the cache to avoid old cached data
    const hasOverlayData =
      this.config.initialValues &&
      (this.config.initialValues.username !== undefined ||
        this.config.initialValues.password !== undefined);

    if (hasOverlayData) {
      this.cipherFormCacheService.clearCache();
      return;
    }

    const cachedCipher = this.cipherFormCacheService.getCachedCipherView();
    if (cachedCipher === null) {
      return;
    }

    const isEditingExistingCipher =
      this.updatedCipherView.id && this.updatedCipherView.id === cachedCipher.id;
    const isCreatingNewCipher =
      !this.updatedCipherView.id &&
      !cachedCipher.id &&
      this.updatedCipherView.type === cachedCipher.type;

    if (isEditingExistingCipher) {
      // Attachment changes happen outside the form and bump the revision date, so keep the fresh values
      cachedCipher.revisionDate = this.updatedCipherView.revisionDate;
      cachedCipher.attachments = this.updatedCipherView.attachments;
    }

    if (isEditingExistingCipher || isCreatingNewCipher) {
      this.updatedCipherView = cachedCipher;
    }
  }

  constructor(
    private formBuilder: FormBuilder,
    private addEditFormService: CipherFormService,
    private toastService: ToastService,
    private i18nService: I18nService,
    private changeDetectorRef: ChangeDetectorRef,
    private cipherFormCacheService: CipherFormCacheService,
    private cipherArchiveService: CipherArchiveService,
    private accountService: AccountService,
  ) {
    this.autoSaveChanges.pipe(debounceTime(3000), takeUntilDestroyed()).subscribe(() => {
      void this.autoSave();
    });
    this.destroyRef.onDestroy(() => this.formChangesSubscription?.unsubscribe());
  }

  private async autoSave(flush = false): Promise<void> {
    if (
      !this.autoSaveEnabled ||
      this.discarded ||
      this.autoSavePaused ||
      this.hasUnsavedPasswordChanges ||
      this.config?.mode !== "edit" ||
      this.loading ||
      this.cipherForm.invalid ||
      this.cipherForm.pending ||
      this.editRevision === this.savedRevision
    ) {
      return;
    }
    try {
      await this.save(false, flush ? undefined : this.editRevision);
    } catch {
      // Keep the cached edits and show a persistent failure state. Manual Save or
      // the next edit can retry without discarding the user's input.
      this.autoSaveStatus = "autoSaveFailed";
    }
  }

  async flushAutoSave(): Promise<boolean> {
    if (!this.autoSaveEnabled) {
      return true;
    }
    await this.autoSave(true);
    if (this.cipherForm.invalid || this.cipherForm.pending) {
      this.cipherForm.markAllAsTouched();
      return false;
    }
    return this.editRevision === this.savedRevision;
  }

  private async save(manual: boolean, expectedRevision?: number): Promise<void> {
    // Manual Save waits for an in-flight auto-save rather than racing it.
    while (this.saveInFlight !== undefined) {
      try {
        await this.saveInFlight;
      } catch (error) {
        if (!manual) {
          throw error;
        }
      }
    }
    if (
      !manual &&
      (this.discarded ||
        this.autoSavePaused ||
        this.hasUnsavedPasswordChanges ||
        this.editRevision === this.savedRevision ||
        (expectedRevision !== undefined && expectedRevision !== this.editRevision))
    ) {
      return;
    }
    this.saveInFlight = this.persist(manual);
    try {
      await this.saveInFlight;
    } finally {
      this.saveInFlight = undefined;
    }
  }

  /**
   * Counts the number of invalid fields in a form group.
   * @param formGroup - The form group to count the invalid fields in.
   * @returns The number of invalid fields in the form group.
   */
  private countInvalidFields(formGroup: FormGroup): number {
    return Object.values(formGroup.controls).reduce((count, control) => {
      if (control instanceof FormGroup) {
        return count + this.countInvalidFields(control);
      }

      // Complex child components may have multiple fields.
      // They can pass `fieldCount` in the errors object to specify how many fields are invalid.
      const fieldCount = control.invalid ? ((control.errors?.["fieldCount"] as number) ?? 1) : 0;
      return count + fieldCount;
    }, 0);
  }

  submit = async () => this.save(true);

  private async persist(manual: boolean): Promise<void> {
    if (!this.config.organizationDataOwnershipDisabled && this.config.organizations.length === 0) {
      this.toastService.showToast({
        variant: "error",
        message: this.i18nService.t("cannotSaveItemNoConfirmedOrgs"),
      });
      return;
    }
    let successToast: string = "editedItem";
    if (this.cipherForm.invalid) {
      this.cipherForm.markAllAsTouched();

      const invalidFieldsCount = this.countInvalidFields(this.cipherForm);
      if (invalidFieldsCount > 0) {
        this.toastService.showToast({
          variant: "error",
          title: null,
          message:
            invalidFieldsCount === 1
              ? this.i18nService.t("singleFieldNeedsAttention")
              : this.i18nService.t("multipleFieldsNeedAttention", invalidFieldsCount),
        });
      }
      return;
    }

    if (manual && this.beforeSubmit) {
      const shouldSubmit = await this.beforeSubmit();
      if (!shouldSubmit) {
        return;
      }
    }

    const revision = this.editRevision;
    // Some save endpoints mutate their input before a request finishes. Save a
    // separate view so a failed request cannot damage the edits used for retry.
    const cipherToSave = CipherView.fromJSON(JSON.parse(JSON.stringify(this.updatedCipherView)));
    const savedSnapshot = CipherView.fromJSON(JSON.parse(JSON.stringify(cipherToSave)));
    // Remember policy-disabled controls before temporarily blocking edits during a write.
    const disabledControls: AbstractControl[] = [];
    const collectDisabled = (control: AbstractControl) => {
      if (control.disabled) {
        disabledControls.push(control);
      } else if (control instanceof FormGroup || control instanceof FormArray) {
        Object.values(control.controls).forEach(collectDisabled);
      }
    };
    if (manual) {
      collectDisabled(this.cipherForm);
      this.disableFormFields();
    }
    if (this.autoSaveEnabled) {
      this.autoSaveStatus = "autoSaveSaving";
    }
    try {
      const userCanArchive = await firstValueFrom(
        this.accountService.activeAccount$.pipe(
          getUserId,
          switchMap((userId) => this.cipherArchiveService.userCanArchive$(userId)),
        ),
      );

      // If the item is archived but user has lost archive permissions, unarchive the item.
      if (!userCanArchive && cipherToSave.archivedDate) {
        cipherToSave.archivedDate = null;
        successToast = "itemRestored";
      }

      let savedCipher: CipherView;
      try {
        savedCipher = await this.addEditFormService.saveCipher(cipherToSave, this.config);
      } catch (error) {
        if (error instanceof RestrictedCipherWriteError) {
          if (this.autoSaveEnabled) {
            this.autoSaveStatus = "autoSaveFailed";
          }
          this.toastService.showToast({
            variant: "error",
            message: this.i18nService.t("restrictedItemChangeRefused"),
          });
          return;
        }
        throw error;
      }

      // A null result means collection changes removed access to the item.
      // Return to the vault through the existing manual-save handler in that case.
      if (!manual && savedCipher == null) {
        this.cipherFormCacheService.clearCache();
        this.cipherSaved.emit(savedCipher);
        return;
      }
      const hasNewerEdits = this.editRevision !== revision;
      if (savedCipher) {
        if (hasNewerEdits) {
          // Keep input typed during the request, with the latest server metadata.
          this.updatedCipherView.revisionDate = savedCipher.revisionDate;
          this.updatedCipherView.key = savedCipher.key;
          this.updatedCipherView.passwordHistory = savedCipher.passwordHistory;
        } else {
          this.updatedCipherView = savedCipher;
        }
      }
      this.savedRevision = revision;
      this.lastSavedCipher = savedSnapshot;
      if (hasNewerEdits) {
        this.cipherFormCacheService.cacheCipherView(this.updatedCipherView);
      } else {
        this.cipherFormCacheService.clearCache();
        this.cipherForm.markAsPristine();
      }
      if (this.autoSaveEnabled) {
        this.autoSaveStatus = this.hasUnsavedPasswordChanges
          ? "passwordChangesRequireSave"
          : hasNewerEdits
            ? "autoSavePending"
            : "autoSaveSaved";
      }
      if (!manual) {
        return;
      }

      this.toastService.showToast({
        variant: "success",
        title: null,
        message: this.i18nService.t(
          this.config.mode === "edit" || this.config.mode === "partial-edit"
            ? successToast
            : "addedItem",
        ),
      });

      this.cipherSaved.emit(savedCipher);
    } catch (error) {
      if (this.autoSaveEnabled) {
        this.autoSaveStatus = "autoSaveFailed";
      }
      throw error;
    } finally {
      if (manual) {
        this.enableFormFields();
        disabledControls.forEach((control) => control.disable({ emitEvent: false }));
      }
    }
  }
}
