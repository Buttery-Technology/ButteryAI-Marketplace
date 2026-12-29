import { Link } from "react-router-dom";
import { useApi } from "@/api/context";
import type { ListingStatus, ListingSummary, Profile } from "@/api/types";
import { ListingGrid } from "@/components/ListingTile/ListingGrid";
import { Notice } from "@/components/Notice/Notice";
import { PagedSection } from "@/components/PagedSection/PagedSection";
import { ReviewList } from "@/components/ReviewList/ReviewList";
import { SignInLink } from "@/components/SignInLink/SignInLink";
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

function Account({ profile }: { profile: Profile }) {
  const api = useApi();
  const deps = [api, profile.id];
  return (
    <>
      <PagedSection
        title="My systems"
        load={(offset) => api.myListings(offset > 0 ? { offset } : undefined)}
        deps={deps}
        empty={
          <>
            You haven&apos;t published a system yet. <Link to="/publish">Publish one</Link>
          </>
        }
      >
        {(items) => (
          <ul className={styles.systems} aria-label="My systems">
            {items.map((l) => (
              <MySystem key={l.id} listing={l} />
            ))}
          </ul>
        )}
      </PagedSection>
      <PagedSection
        title="Favorites"
        load={(offset) => api.myFavorites(offset > 0 ? { offset } : undefined)}
        deps={deps}
        empty="No favorites yet."
      >
        {(items) => <ListingGrid listings={items} label="Favorites" />}
      </PagedSection>
      <PagedSection
        title="My reviews"
        load={(offset) => api.myReviews(offset > 0 ? { offset } : undefined)}
        deps={deps}
        empty="You haven't written a review yet."
      >
        {(items) => <ReviewList reviews={items} label="My reviews" />}
      </PagedSection>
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
      {profile ? <Account profile={profile} /> : null}
    </div>
  );
}

export default Me;
