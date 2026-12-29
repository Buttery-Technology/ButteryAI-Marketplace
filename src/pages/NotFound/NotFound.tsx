import { Link } from "react-router-dom";
import { Notice } from "@/components/Notice/Notice";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import buttons from "@/styles/buttons.module.scss";

export function NotFound() {
  useDocumentTitle("Not found · ButteryAI Marketplace");
  return (
    <Notice
      title="We couldn't find that."
      actions={
        <Link className={buttons.primary} to="/">
          Browse the marketplace
        </Link>
      }
    >
      The link may be wrong, or the page has moved.
    </Notice>
  );
}

export default NotFound;
