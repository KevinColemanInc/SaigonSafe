import { mock } from "jest-mock-extended";
import { firstValueFrom, of, Subject } from "rxjs";

import { Message, MessageListener } from "@bitwarden/common/platform/messaging";
import { UserId } from "@bitwarden/common/types/guid";
import { CipherView } from "@bitwarden/common/vault/models/view/cipher.view";
import { CipherService } from "@bitwarden/common/vault/services/cipher.service";
import { CipherListView } from "@bitwarden/sdk-internal";

import { BrowserApi } from "../../platform/browser/browser-api";

import {
  CIPHER_LIST_VIEWS_CHANGED,
  ForegroundCipherService,
  GET_CIPHER_LIST_VIEWS,
} from "./foreground-cipher.service";

describe("ForegroundCipherService", () => {
  const userId = "user-id" as UserId;
  let messages$: Subject<Message<Record<string, unknown>>>;
  let sendMessageWithResponse: jest.SpyInstance;
  let service: ForegroundCipherService;
  let localListViews: jest.SpyInstance;

  const listViews = (name: string) => [{ id: "cipher-id", name }] as unknown as CipherListView[];

  beforeEach(() => {
    messages$ = new Subject();
    sendMessageWithResponse = jest
      .spyOn(BrowserApi, "sendMessageWithResponse")
      .mockResolvedValue({ result: listViews("first") });

    // Only the list-view stream is under test; the inherited dependencies stay mocks.
    const cipherServiceDeps = Array.from({ length: 14 }, () =>
      mock<any>(),
    ) as ConstructorParameters<typeof CipherService>;
    service = new ForegroundCipherService(new MessageListener(messages$), ...cipherServiceDeps);
    localListViews = jest
      .spyOn(service as any, "localCipherListViewsIncludingRestricted$")
      .mockReturnValue(of(listViews("local")));
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("takes the list views from the background instead of decrypting them", async () => {
    const views = await firstValueFrom(service.cipherListViewsIncludingRestricted$(userId));

    expect(views).toEqual(listViews("first"));
    expect(localListViews).not.toHaveBeenCalled();
    expect(sendMessageWithResponse).toHaveBeenCalledWith(GET_CIPHER_LIST_VIEWS, { userId });
  });

  it("fetches again when the background announces new list views", async () => {
    const emitted: (CipherListView[] | CipherView[] | null)[] = [];
    service.cipherListViewsIncludingRestricted$(userId).subscribe((views) => emitted.push(views));
    await Promise.resolve();

    sendMessageWithResponse.mockResolvedValue({ result: listViews("second") });
    messages$.next({ command: CIPHER_LIST_VIEWS_CHANGED });
    await Promise.resolve();
    await Promise.resolve();

    expect(emitted.at(-1)).toEqual(listViews("second"));
    expect(sendMessageWithResponse).toHaveBeenCalledTimes(2);
  });

  it("ignores the overlay's updateOverlayCiphers, which nothing sends anymore", async () => {
    service.cipherListViewsIncludingRestricted$(userId).subscribe();
    await Promise.resolve();

    messages$.next({ command: "updateOverlayCiphers" });
    await Promise.resolve();

    expect(sendMessageWithResponse).toHaveBeenCalledTimes(1);
  });

  it.each([undefined, { result: null }, { error: { message: "Background failed" } }])(
    "loads local list views when the background supplies no list (%p)",
    async (response) => {
      sendMessageWithResponse.mockResolvedValueOnce(response);

      await expect(
        firstValueFrom(service.cipherListViewsIncludingRestricted$(userId)),
      ).resolves.toEqual(listViews("local"));
      expect(localListViews).toHaveBeenCalledWith(userId);
    },
  );

  it("loads local list views when the background stalls", async () => {
    jest.useFakeTimers();
    try {
      sendMessageWithResponse.mockReturnValueOnce(new Promise(() => {}));
      const result = firstValueFrom(service.cipherListViewsIncludingRestricted$(userId));

      await jest.advanceTimersByTimeAsync(2000);

      await expect(result).resolves.toEqual(listViews("local"));
    } finally {
      jest.useRealTimers();
    }
  });

  it("drops its copy of the list views when the cache is cleared", async () => {
    const emitted: (CipherListView[] | CipherView[] | null)[] = [];
    service.cipherListViewsIncludingRestricted$(userId).subscribe((views) => emitted.push(views));
    await Promise.resolve();

    jest.spyOn(Object.getPrototypeOf(ForegroundCipherService.prototype), "clearCache");
    Object.getPrototypeOf(ForegroundCipherService.prototype).clearCache.mockResolvedValue(
      undefined,
    );
    await service.clearCache(userId);

    expect(emitted.at(-1)).toBeNull();
  });
});
