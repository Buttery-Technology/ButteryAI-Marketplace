import { Link } from "react-router-dom";
import type { ListingSummary } from "@/api/types";
import { SpecialistMark } from "@/components/SpecialistMark/SpecialistMark";
import tile from "@/components/Tile/Tile.module.scss";
import { categoryLabel, specialistForCategory } from "@/lib/categories";
import { listingPath } from "@/lib/routes";
import styles from "./ListingTile.module.scss";

const byline = (l: ListingSummary): string | undefined => {
  if (l.publisher) return `@${l.publisher.handle}`;
  if (l.kind === "hfModel") return "On Hugging Face";
  if (l.kind === "model") return "Model";
  return undefined;
};

export function ListingTile({ listing }: { listing: ListingSummary }) {
  const meta = [byline(listing), listing.categories[0] ? categoryLabel(listing.categories[0]) : undefined]
    .filter(Boolean)
    .join(" · ");
  return (
    <Link className={`${tile.tile} ${styles.link}`} to={listingPath(listing)}>
      <SpecialistMark
        className={tile.mark}
        name={specialistForCategory(listing.categories, listing.id)}
        size={30}
      />
      <span className={tile.name}>{listing.title}</span>
      {meta ? <span className={tile.meta}>{meta}</span> : null}
      {listing.summary ? <span className={tile.summary}>{listing.summary}</span> : null}
      {listing.kind === "model" ? null : <span className={tile.foot}>Free</span>}
    </Link>
  );
}

export default ListingTile;
