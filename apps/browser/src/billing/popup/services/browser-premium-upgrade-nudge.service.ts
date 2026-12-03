import { inject, Injectable } from "@angular/core";
import { firstValueFrom, switchMap } from "rxjs";

import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { getUserId } from "@bitwarden/common/auth/services/account.service";
import { PremiumUpgradeNudgeService } from "@bitwarden/common/billing/abstractions/premium-upgrade-nudge.service";
import { CipherArchiveService } from "@bitwarden/common/vault/abstractions/cipher-archive.service";

import { BrowserPremiumUpgradePromptService } from "./browser-premium-upgrade-prompt.service";

@Injectable()
export class BrowserPremiumUpgradeNudgeService implements PremiumUpgradeNudgeService {
  private readonly accountService = inject(AccountService);
  private readonly archiveService = inject(CipherArchiveService);
  private readonly promptService = inject(BrowserPremiumUpgradePromptService);

  async hasPremiumOrShowUpgradeNudge(): Promise<boolean> {
    const canArchive = await firstValueFrom(
      this.accountService.activeAccount$.pipe(
        getUserId,
        switchMap((userId) => this.archiveService.userCanArchive$(userId)),
      ),
    );
    if (!canArchive) {
      await this.promptService.promptForPremium();
    }
    return canArchive;
  }
}
