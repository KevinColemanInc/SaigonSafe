import { TestBed } from "@angular/core/testing";
import { mock } from "jest-mock-extended";

import { PremiumUpgradePromptService } from "@bitwarden/common/vault/abstractions/premium-upgrade-prompt.service";

import { PremiumBadgeComponent } from "./premium-badge.component";

describe("PremiumBadgeComponent", () => {
  it("keeps subscription promotions hidden while allowing an explicit action to invoke the prompt", async () => {
    const promptService = mock<PremiumUpgradePromptService>();
    TestBed.configureTestingModule({
      imports: [PremiumBadgeComponent],
      providers: [{ provide: PremiumUpgradePromptService, useValue: promptService }],
    });
    const fixture = TestBed.createComponent(PremiumBadgeComponent);
    fixture.componentRef.setInput("organizationId", "org-1");
    fixture.componentRef.setInput("iconOnly", true);
    fixture.detectChanges();

    expect(fixture.nativeElement.childElementCount).toBe(0);
    expect(promptService.promptForPremium).not.toHaveBeenCalled();

    await fixture.componentInstance.promptForPremium(new Event("click"));
    expect(promptService.promptForPremium).toHaveBeenCalledWith("org-1");
  });
});
