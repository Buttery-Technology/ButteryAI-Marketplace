import { errorMessage } from "@/api/errors";
import type { ListingDetail } from "@/api/types";
import type { Resource } from "@/api/useResource";
import { Discussion } from "@/components/Discussion/Discussion";
import { RecordRow } from "@/components/RecordWindow/RecordWindow";
import { Reviews } from "@/components/Reviews/Reviews";
import buttons from "@/styles/buttons.module.scss";
import styles from "./ListingConversation.module.scss";

type Props = { detail: Pick<Resource<ListingDetail>, "status" | "data" | "error" | "reload"> };

export function ListingConversation({ detail }: Props) {
  const data = detail.data;
  const waiting =
    detail.status === "error" ? (
      <p className={styles.muted}>
        {errorMessage(detail.error)}{" "}
        <button type="button" className={buttons.link} onClick={detail.reload}>
          Try again
        </button>
      </p>
    ) : (
      <p className={styles.muted}>Loading.</p>
    );

  return (
    <>
      <RecordRow label="Reviews">
        {data ? <Reviews key={data.id} listingID={data.id} initial={data.reviews} viewer={data.viewer} /> : waiting}
      </RecordRow>
      <RecordRow label="Discussion">
        {data ? <Discussion key={data.id} listingID={data.id} initial={data.comments} /> : waiting}
      </RecordRow>
    </>
  );
}

export default ListingConversation;
