import { useApi } from "@/api/context";
import type { Profile as ProfileData } from "@/api/types";
import { useResource } from "@/api/useResource";
import { Avatar } from "@/components/Avatar/Avatar";
import { ErrorView } from "@/components/ErrorView/ErrorView";
import { ListingGrid } from "@/components/ListingTile/ListingGrid";
import { PagedSection } from "@/components/PagedSection/PagedSection";
import { ReportButton } from "@/components/ReportButton/ReportButton";
import { ReviewList } from "@/components/ReviewList/ReviewList";
import { formatDay } from "@/lib/facts";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import styles from "./Profile.module.scss";

export type ProfileProps = { handle: string };

function Lists({ handle }: { handle: string }) {
  const api = useApi();
  return (
    <>
      <PagedSection
        title="Systems"
        load={(offset) => api.listListings({ publisher: handle, ...(offset > 0 ? { offset } : {}) })}
        deps={[api, handle]}
        empty="No systems yet."
      >
        {(items) => <ListingGrid listings={items} label="Systems" />}
      </PagedSection>
      <PagedSection
        title="Reviews"
        load={(offset) => api.listProfileReviews(handle, offset > 0 ? { offset } : undefined)}
        deps={[api, handle]}
        empty="No reviews yet."
      >
        {(items) => <ReviewList reviews={items} label="Reviews" />}
      </PagedSection>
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
        <ReportButton targetType="profile" targetID={profile.id} className={styles.report} />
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
