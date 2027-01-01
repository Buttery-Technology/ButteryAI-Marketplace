import { ApiError } from "@/api/client";
import { errorMessage } from "@/api/errors";
import { Notice } from "@/components/Notice/Notice";
import { SignInLink } from "@/components/SignInLink/SignInLink";
import { NotFound } from "@/pages/NotFound/NotFound";
import { Removed } from "@/pages/Removed/Removed";
import buttons from "@/styles/buttons.module.scss";

type Props = { error: unknown; onRetry?: () => void };

export function ErrorView({ error, onRetry }: Props) {
  const status = error instanceof ApiError ? error.status : undefined;
  if (status === 404) return <NotFound />;
  if (status === 410) return <Removed />;
  if (status === 401)
    return (
      <Notice title="Sign in to continue." actions={<SignInLink className={buttons.primary} />}>
        Use your ButteryAI account.
      </Notice>
    );
  return (
    <Notice
      title="That didn't load."
      role="alert"
      actions={
        onRetry ? (
          <button type="button" className={buttons.ghost} onClick={onRetry}>
            Try again
          </button>
        ) : null
      }
    >
      {errorMessage(error)}
    </Notice>
  );
}

export default ErrorView;
