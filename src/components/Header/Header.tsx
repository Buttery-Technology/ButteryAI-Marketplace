import { useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useApi } from "@/api/context";
import logo from "@/assets/logos/ButteryAI-Logo.svg";
import { Notice } from "@/components/Notice/Notice";
import { SignInLink } from "@/components/SignInLink/SignInLink";
import { STAFF_QUEUE_EVENT } from "@/lib/staff";
import { useSession } from "@/session/SessionContext";
import styles from "./Header.module.scss";

const ERROR_TITLE = { load: "We couldn't check your sign-in", signOut: "We couldn't sign you out" } as const;

const navClass = ({ isActive }: { isActive: boolean }) => (isActive ? `${styles.link} ${styles.active}` : styles.link);

function useStaffQueue(isStaff: boolean): number | null {
  const api = useApi();
  const { pathname } = useLocation();
  const [count, setCount] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!isStaff) return;
    const bump = () => setTick((t) => t + 1);
    window.addEventListener(STAFF_QUEUE_EVENT, bump);
    return () => window.removeEventListener(STAFF_QUEUE_EVENT, bump);
  }, [isStaff]);
  useEffect(() => {
    if (!isStaff) return;
    let live = true;
    api.staffListings({ status: "inReview", limit: 1 }).then(
      (p) => live && setCount(p.total),
      () => live && setCount(null),
    );
    return () => {
      live = false;
    };
  }, [api, isStaff, pathname, tick]);
  return isStaff ? count : null;
}

export function Header() {
  const session = useSession();
  const queue = useStaffQueue(session.isStaff);
  const handle = session.status === "signedIn" ? session.profile?.handle : undefined;

  return (
    <>
      <header className={styles.header}>
        <Link to="/" className={styles.brand} aria-label="ButteryAI Marketplace home">
          <img className={styles.brandMark} src={logo} alt="" width={48} height={48} />
          <span className={styles.brandText}>Marketplace</span>
        </Link>
        <nav className={styles.menu} aria-label="Main">
          {session.status === "signedIn" ? (
            <>
              <NavLink to="/publish" className={navClass}>
                Publish
              </NavLink>
              {session.isStaff ? (
                <NavLink
                  to="/staff"
                  className={navClass}
                  aria-label={queue ? `Staff, ${queue} in review` : "Staff"}
                >
                  Staff
                  {queue ? <span className={styles.badge}>{queue}</span> : null}
                </NavLink>
              ) : null}
              <span className={styles.divider} aria-hidden="true" />
              <NavLink to="/me" className={navClass}>
                {handle ? `@${handle}` : "Your profile"}
              </NavLink>
              <button type="button" className={styles.link} onClick={() => void session.signOut()}>
                Sign out
              </button>
            </>
          ) : session.status === "signedOut" ? (
            <SignInLink className={styles.link} />
          ) : null}
        </nav>
      </header>
      {session.error ? (
        <div className={styles.notice}>
          <Notice title={ERROR_TITLE[session.error.during]} role="alert">
            {session.error.message}
          </Notice>
        </div>
      ) : null}
    </>
  );
}

export default Header;
