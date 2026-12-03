import { catchError, defer, filter, of, startWith, Subject, switchMap, timeout } from "rxjs";

import { MessageListener } from "@bitwarden/common/platform/messaging";
import { UserId } from "@bitwarden/common/types/guid";
import { CipherService } from "@bitwarden/common/vault/services/cipher.service";
import { perUserCache$ } from "@bitwarden/common/vault/utils/observable-utilities";
import { CipherListView } from "@bitwarden/sdk-internal";

import { BrowserApi } from "../../platform/browser/browser-api";

const BACKGROUND_LIST_TIMEOUT_MS = 2000;

export const GET_CIPHER_LIST_VIEWS = "getCipherListViews";

/** What the background's `ListViewsAnnouncerService` sends each time its list views change. */
export const CIPHER_LIST_VIEWS_CHANGED = "cipherListViewsChanged";

/**
 * The popup's cipher service. Takes the list views from the background, which already
 * decrypted them. If the background is unavailable, decrypts the local vault in the popup.
 */
export class ForegroundCipherService extends CipherService {
  private readonly clearListViews$ = new Subject<UserId | null>();

  constructor(
    private readonly messageListener: MessageListener,
    ...cipherServiceArgs: ConstructorParameters<typeof CipherService>
  ) {
    super(...cipherServiceArgs);
  }

  // Fetches when opened and whenever the background announces new list views, so the popup
  // never asks before the background caught up with a change.
  override cipherListViewsIncludingRestricted$ = perUserCache$(
    (userId: UserId) =>
      this.messageListener.allMessages$.pipe(
        filter((message) => message.command === CIPHER_LIST_VIEWS_CHANGED),
        startWith(null),
        switchMap(() =>
          defer(() =>
            BrowserApi.sendMessageWithResponse<{ result?: CipherListView[] }>(
              GET_CIPHER_LIST_VIEWS,
              { userId },
            ),
          ).pipe(
            timeout({ first: BACKGROUND_LIST_TIMEOUT_MS }),
            catchError(() => of(undefined)),
            switchMap((response) =>
              response?.result != null
                ? of(response.result)
                : this.localCipherListViewsIncludingRestricted$(userId),
            ),
          ),
        ),
      ),
    this.clearListViews$,
  );

  /** Drops the popup's copy of the list views too, e.g. on lock. */
  override async clearCache(userId?: UserId): Promise<void> {
    await super.clearCache(userId);
    this.clearListViews$.next(userId ?? null);
  }
}
