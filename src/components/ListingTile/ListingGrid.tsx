import type { ListingSummary } from "@/api/types";
import tile from "@/components/Tile/Tile.module.scss";
import { ListingTile } from "./ListingTile";
import styles from "./ListingTile.module.scss";

export function ListingGrid({ listings, label }: { listings: ListingSummary[]; label?: string }) {
  return (
    <ul className={tile.grid} aria-label={label}>
      {listings.map((l) => (
        <li key={l.id} className={styles.item}>
          <ListingTile listing={l} />
        </li>
      ))}
    </ul>
  );
}

export default ListingGrid;
