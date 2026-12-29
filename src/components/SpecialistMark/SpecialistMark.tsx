import { HEX_PATH, HEX_VIEWBOX } from "./hex";
import { SPECIALISTS, type SpecialistName } from "./specialists";

type Props = { name: SpecialistName; size?: number; className?: string };

export const SpecialistMark = ({ name, size, className }: Props) => (
  <svg
    className={className}
    viewBox={HEX_VIEWBOX}
    width={size}
    height={size === undefined ? undefined : Math.round(size * 1.1)}
    aria-hidden="true"
  >
    <path d={HEX_PATH} fill={SPECIALISTS[name].color} />
    <g
      transform="translate(33 18) scale(1.25) translate(-12 -12)"
      fill="none"
      stroke="#fff"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {SPECIALISTS[name].glyph.map((p) => (
        <path key={p} d={p} vectorEffect="non-scaling-stroke" />
      ))}
    </g>
  </svg>
);

export default SpecialistMark;
