import { TestBed } from "@angular/core/testing";
import { mock } from "jest-mock-extended";
import { of } from "rxjs";

import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { mockAccountServiceWith } from "@bitwarden/common/spec";
import { UserId } from "@bitwarden/common/types/guid";
import { CipherArchiveService } from "@bitwarden/common/vault/abstractions/cipher-archive.service";

import { BrowserPremiumUpgradeNudgeService } from "./browser-premium-upgrade-nudge.service";
import { BrowserPremiumUpgradePromptService } from "./browser-premium-upgrade-prompt.service";

describe("BrowserPremiumUpgradeNudgeService", () => {
  it.each([true, false])("uses the server-backed archive permission (%s)", async (canArchive) => {
    const userId = "user-1" as UserId;
    const archiveService = mock<CipherArchiveService>();
    archiveService.userCanArchive$.mockReturnValue(of(canArchive));
    const promptService = mock<BrowserPremiumUpgradePromptService>();
    TestBed.configureTestingModule({
      providers: [
        BrowserPremiumUpgradeNudgeService,
        { provide: AccountService, useValue: mockAccountServiceWith(userId) },
        { provide: CipherArchiveService, useValue: archiveService },
        { provide: BrowserPremiumUpgradePromptService, useValue: promptService },
      ],
    });

    await expect(
      TestBed.inject(BrowserPremiumUpgradeNudgeService).hasPremiumOrShowUpgradeNudge(),
    ).resolves.toBe(canArchive);
    expect(archiveService.userCanArchive$).toHaveBeenCalledWith(userId);
    expect(promptService.promptForPremium).toHaveBeenCalledTimes(canArchive ? 0 : 1);
  });
});
