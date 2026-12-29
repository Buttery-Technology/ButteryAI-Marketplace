import { useParams, useNavigate } from "react-router-dom";
import { useApi } from "@/api/context";
import { useResource } from "@/api/useResource";
import { ErrorView } from "@/components/ErrorView/ErrorView";
import { flashState } from "@/components/Flash/Flash";
import { Notice } from "@/components/Notice/Notice";
import { SignInLink } from "@/components/SignInLink/SignInLink";
import { listingToDraft } from "@/lib/publish";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { NotFound } from "@/pages/NotFound/NotFound";
import { useSession } from "@/session/SessionContext";
import buttons from "@/styles/buttons.module.scss";
import { ListingForm } from "./Publish";
import styles from "./Publish.module.scss";

function EditLoader({ slug }: { slug: string }) {
  const api = useApi();
  const navigate = useNavigate();
  const listing = useResource(() => api.getListing(slug), [api, slug]);
  const l = listing.data;
  useDocumentTitle(l ? `Edit ${l.title} · ButteryAI Marketplace` : "Edit · ButteryAI Marketplace");

  if (listing.status === "error") return <ErrorView error={listing.error} onRetry={listing.reload} />;
  if (!l) return null;
  if (!l.viewer?.isPublisher || l.kind !== "system") return <NotFound />;

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>Edit {l.title}</h1>
        <p className={styles.lead}>Saving a change to the configuration or details adds a new version.</p>
      </header>
      <ListingForm
        key={l.id}
        mode="edit"
        initial={listingToDraft(l)}
        slug={l.slug ?? l.id}
        save={(body) => api.updateListing(l.id, body)}
        onSaved={() => navigate("/me", { state: flashState({ kind: "saved" }) })}
        onDelete={async () => {
          await api.deleteListing(l.id);
          navigate("/me", { state: flashState({ kind: "deleted", title: l.title }) });
        }}
      />
    </div>
  );
}

export function EditListing() {
  const session = useSession();
  const { slug = "" } = useParams();

  if (session.status === "loading") return null;
  if (session.status === "signedOut")
    return (
      <Notice title="Sign in to edit this listing." actions={<SignInLink className={buttons.primary} />}>
        Only the publisher can edit a listing.
      </Notice>
    );
  return <EditLoader slug={slug} />;
}

export default EditListing;
