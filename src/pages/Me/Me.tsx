import { Link } from "react-router-dom";
import { useApi } from "@/api/context";
import type { ListingStatus, ListingSummary } from "@/api/types";
import { ListSection } from "@/components/ListSection/ListSection";
import { ListingGrid } from "@/components/ListingTile/ListingGrid";
import { Notice } from "@/components/Notice/Notice";
import { PagedFooter } from "@/components/PagedFooter/PagedFooter";
import { ReviewList } from "@/components/ReviewList/ReviewList";
import { SignInLink } from "@/components/SignInLink/SignInLink";
import { usePagedList } from "@/hooks/usePagedList";
import { editSystemPath, listingPath, profilePath } from "@/lib/routes";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { useSession } from "@/session/SessionContext";
import buttons from "@/styles/buttons.module.scss";
import styles from "./Me.module.scss";
import { ProfileForm } from "./ProfileForm";

const STATUS_LINE: Record<ListingStatus, string> = {
  draft: "Draft.",
  inReview: "In review. First listings are usually reviewed within a day.",
  public: "Live.",
  hidden: "Hidden by staff.",
  removed: "Removed.",
};

function MySystem({ listing }: { listing: ListingSummary }) {
  return (
    <li className={styles.system}>
      <div className={styles.systemText}>
        {listing.status === "removed" ? (
          <span className={styles.systemTitle}>{listing.title}</span>
        ) : (
          <Link className={styles.systemTitle} to={listingPath(listing)}>
            {listing.title}
          </Link>
        )}
        <p className={styles.state}>{STATUS_LINE[listing.status]}</p>
      </div>
      {listing.status === "removed" ? null : (
        <Link className={`${buttons.ghost} ${buttons.small}`} to={editSystemPath(listing.slug ?? listing.id)}>
          Edit
        </Link>
      )}
    </li>
  );
}

function Account() {
  const api = useApi();
  const systems = usePagedList((q) => api.myListings(q), undefined, { pageSize: 24 });
  const favorites = usePagedList((q) => api.myFavorites(q), undefined, { pageSize: 24 });
  const reviews = usePagedList((q) => api.myReviews(q));
  return (
    <>
      <ListSection title="My systems">
        {systems.items.length > 0 ? (
          <ul className={styles.systems} aria-label="My systems">
            {systems.items.map((l) => (
              <MySystem key={l.id} listing={l} />
            ))}
          </ul>
        ) : null}
        <PagedFooter
          list={systems}
          empty={
            <>
              You haven&apos;t published a system yet. <Link to="/publish">Publish one</Link>
            </>
          }
          loadingText="Loading."
          moreLabel="Load more systems"
        />
      </ListSection>
      <ListSection title="Favorites">
        {favorites.items.length > 0 ? <ListingGrid listings={favorites.items} label="Favorites" /> : null}
        <PagedFooter list={favorites} empty="No favorites yet." loadingText="Loading." moreLabel="Load more favorites" />
      </ListSection>
      <ListSection title="My reviews">
        {reviews.items.length > 0 ? <ReviewList reviews={reviews.items} label="My reviews" /> : null}
        <PagedFooter
          list={reviews}
          empty="You haven't written a review yet."
          loadingText="Loading."
          moreLabel="Load more reviews"
        />
      </ListSection>
    </>
  );
}

export function Me() {
  const session = useSession();
  useDocumentTitle("Your account · ButteryAI Marketplace");
  if (session.status === "loading") return <div className={styles.loading} aria-busy="true" />;
  if (session.status === "signedOut")
    return (
      <Notice title="Sign in to manage your profile." actions={<SignInLink className={buttons.primary} />}>
        Use your ButteryAI account.
      </Notice>
    );
  const { profile } = session;
  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Your account</h1>
      <section className={styles.profile} aria-labelledby="me-profile">
        <h2 id="me-profile" className={styles.heading}>
          Profile
        </h2>
        {profile ? (
          <p className={styles.public}>
            <Link to={profilePath(profile.handle)}>View your public profile</Link>
          </p>
        ) : (
          <p className={styles.public}>Pick a handle and a name to publish systems and write reviews.</p>
        )}
        <ProfileForm profile={profile} />
      </section>
      {profile ? <Account key={profile.id} /> : null}
    </div>
  );
}

export default Me;
