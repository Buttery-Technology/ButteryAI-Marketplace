import type { ProfileRef } from "@/api/types";
import styles from "./Avatar.module.scss";

type Props = { profile: Pick<ProfileRef, "handle" | "displayName" | "avatarURL">; size: number; className?: string };

export function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

function initials({ displayName, handle }: Props["profile"]): string {
  const words = displayName.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 0 ? words.slice(0, 2).map((w) => Array.from(w)[0]) : [Array.from(handle)[0]];
  return letters.join("").toUpperCase();
}

export function Avatar({ profile, size, className }: Props) {
  const url = profile.avatarURL && isHttpsUrl(profile.avatarURL) ? profile.avatarURL : undefined;
  return (
    <span
      className={className ? `${styles.avatar} ${className}` : styles.avatar}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.4) }}
    >
      {url ? (
        <img className={styles.image} src={url} alt="" referrerPolicy="no-referrer" loading="lazy" />
      ) : (
        <span aria-hidden="true">{initials(profile)}</span>
      )}
    </span>
  );
}

export default Avatar;
