import { CipherType, FieldType } from "@bitwarden/common/vault/enums";
import { CipherView } from "@bitwarden/common/vault/models/view/cipher.view";
import { FieldView } from "@bitwarden/common/vault/models/view/field.view";

import {
  getOtherCustomFields,
  getSecondaryUsernameField,
  SECONDARY_USERNAME_FIELD_NAME,
  setSecondaryUsername,
} from "./secondary-username";

describe("secondary username storage", () => {
  let cipher: CipherView;

  beforeEach(() => {
    cipher = new CipherView();
    cipher.type = CipherType.Login;
    cipher.login.username = "primary";
  });

  it("round trips a standard text custom field without changing the autofill username", () => {
    setSecondaryUsername(cipher, "alternate@example.com");
    const restored = CipherView.fromJSON(JSON.parse(JSON.stringify(cipher)));
    expect(restored.login.username).toBe("primary");
    expect(restored.fields).toHaveLength(1);
    expect(getSecondaryUsernameField(restored)).toMatchObject({
      name: SECONDARY_USERNAME_FIELD_NAME,
      value: "alternate@example.com",
      type: FieldType.Text,
    });
  });

  it("updates in place and removes only the secondary username when cleared", () => {
    const other = Object.assign(new FieldView(), { name: "Account ID", value: "1234" });
    cipher.fields = [other];
    setSecondaryUsername(cipher, "first");
    const field = getSecondaryUsernameField(cipher);
    setSecondaryUsername(cipher, "second");
    expect(cipher.fields).toEqual([other, field]);
    expect(field?.value).toBe("second");
    setSecondaryUsername(cipher, "");
    expect(cipher.fields).toEqual([other]);
  });

  it("does not turn hidden, boolean or linked fields into a visible username", () => {
    cipher.fields = [FieldType.Hidden, FieldType.Boolean, FieldType.Linked].map((type) =>
      Object.assign(new FieldView(), {
        name: SECONDARY_USERNAME_FIELD_NAME,
        type,
        value: "secret",
      }),
    );
    const originalFields = [...cipher.fields];
    expect(getSecondaryUsernameField(cipher)).toBeUndefined();
    setSecondaryUsername(cipher, "secondary");
    expect(getOtherCustomFields(cipher)).toEqual(originalFields);
    setSecondaryUsername(cipher, null);
    expect(cipher.fields).toEqual(originalFields);
  });

  it("leaves fields on other item types in the custom fields section", () => {
    setSecondaryUsername(cipher, "secondary");
    cipher.type = CipherType.Identity;
    const fields = [...cipher.fields!];
    expect(getSecondaryUsernameField(cipher)).toBeUndefined();
    expect(getOtherCustomFields(cipher)).toEqual(fields);
    setSecondaryUsername(cipher, "changed");
    expect(cipher.fields).toEqual(fields);
  });

  it("does not create an empty custom field", () => {
    setSecondaryUsername(cipher, "");
    expect(cipher.fields ?? []).toEqual([]);
    expect(getOtherCustomFields(null)).toEqual([]);
  });
});
