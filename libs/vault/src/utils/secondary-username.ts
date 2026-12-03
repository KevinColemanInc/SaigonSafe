import { CipherType, FieldType } from "@bitwarden/common/vault/enums";
import { CipherView } from "@bitwarden/common/vault/models/view/cipher.view";
import { FieldView } from "@bitwarden/common/vault/models/view/field.view";

// Keep the stored name stable across languages and compatible with other clients.
export const SECONDARY_USERNAME_FIELD_NAME = "Secondary username";

export function getSecondaryUsernameField(
  cipher: CipherView | null | undefined,
): FieldView | undefined {
  return cipher?.type === CipherType.Login
    ? cipher.fields?.find(
        (field) => field.type === FieldType.Text && field.name === SECONDARY_USERNAME_FIELD_NAME,
      )
    : undefined;
}

export function getOtherCustomFields(cipher: CipherView | null | undefined): FieldView[] {
  const secondaryUsername = getSecondaryUsernameField(cipher);
  return (cipher?.fields ?? []).filter((field) => field !== secondaryUsername);
}

export function setSecondaryUsername(cipher: CipherView, value: string | null | undefined): void {
  const field = getSecondaryUsernameField(cipher);
  if (field) {
    if (value) {
      field.value = value;
    } else {
      cipher.fields = cipher.fields!.filter((entry) => entry !== field);
    }
  } else if (value && cipher.type === CipherType.Login) {
    const newField = new FieldView();
    newField.name = SECONDARY_USERNAME_FIELD_NAME;
    newField.value = value;
    cipher.fields = [...(cipher.fields ?? []), newField];
  }
}
