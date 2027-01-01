import { Link } from "react-router-dom";
import { Notice } from "@/components/Notice/Notice";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import buttons from "@/styles/buttons.module.scss";

export function Removed() {
  useDocumentTitle("Removed · ButteryAI Marketplace");
  return (
    <Notice
      title="This listing was removed."
      actions={
        <Link className={buttons.primary} to="/">
          Browse the marketplace
        </Link>
      }
    />
  );
}

export default Removed;
