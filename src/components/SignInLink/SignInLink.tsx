import type { ReactNode } from "react";
import { createPath, useLocation } from "react-router-dom";
import { config } from "@/lib/config";
import { signInUrl } from "@/session/session";

export function useSignInHref(): string {
  const location = useLocation();
  return signInUrl(config.webOrigin, window.location.origin + createPath(location));
}

export function SignInLink({ className, children = "Sign in" }: { className?: string; children?: ReactNode }) {
  return (
    <a className={className} href={useSignInHref()}>
      {children}
    </a>
  );
}

export default SignInLink;
