import { useApi } from "@/api/context";
import type { Profile as ProfileData } from "@/api/types";
import { useResource } from "@/api/useResource";
import { Avatar } from "@/components/Avatar/Avatar";
import { ErrorView } from "@/components/ErrorView/ErrorView";
import { ListSection } from "@/components/ListSection/ListSection";
import { ListingGrid } from "@/components/ListingTile/ListingGrid";
import { PagedFooter } from "@/components/PagedFooter/PagedFooter";
import { ReportDialog } from "@/components/ReportDialog/ReportDialog";
import { ReviewList } from "@/components/ReviewList/ReviewList";
import { usePagedList } from "@/hooks/usePagedList";
import { formatDay } from "@/lib/facts";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import styles from "./Profile.module.scss";

export type ProfileProps = { handle: string };

function Lists({ handle }: { handle: string }) {
  const api = useApi();
  const systems = usePagedList((q) => api.listListings({ publisher: handle, ...q }), undefined, { pageSize: 24 });
  const reviews = usePagedList((q) => api.listProfileReviews(handle, q));
  return (
    <>
      <ListSection title="Systems">
        {systems.items.length > 0 ? <ListingGrid listings={systems.items} label="Systems" /> : null}
        <PagedFooter list={systems} empty="No systems yet." loadingText="Loading." moreLabel="Load more systems" />
      </ListSection>
      <ListSection title="Reviews">
        {reviews.items.length > 0 ? <ReviewList reviews={reviews.items} label="Reviews" /> : null}
        <PagedFooter list={reviews} empty="No reviews yet." loadingText="Loading." moreLabel="Load more reviews" />
      </ListSection>
    </>
  );
}

function ProfileBody({ profile }: { profile: ProfileData }) {
  useDocumentTitle(`${profile.displayName} · ButteryAI Marketplace`);
  const joined = formatDay(profile.createdAt);
  const suspended = profile.status === "suspended";
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <Avatar profile={profile} size={72} />
        <div className={styles.who}>
          <h1 className={styles.name}>{profile.displayName}</h1>
          <p className={styles.meta}>
            <span>@{profile.handle}</span>
            {joined ? <span>Joined {joined}</span> : null}
          </p>
        </div>
        <ReportDialog targetType="profile" targetID={profile.id} />
      </header>
      {profile.bio && !suspended ? <p className={styles.bio}>{profile.bio}</p> : null}
      {suspended ? (
        <p className={styles.suspended} role="status">
          This profile is suspended.
        </p>
      ) : (
        <Lists handle={profile.handle} />
      )}
    </div>
  );
}

export function Profile({ handle }: ProfileProps) {
  const api = useApi();
  const profile = useResource(() => api.getProfile(handle), [api, handle]);
  if (profile.data) return <ProfileBody profile={profile.data} />;
  if (profile.status === "error") return <ErrorView error={profile.error} onRetry={profile.reload} />;
  return <div className={styles.loading} aria-busy="true" />;
}

export default Profile;
