interface NatureMapsMarkProps {
  size?: number;
  className?: string;
}

/**
 * Isotipo de Nature MAPS (pin botánico central + dos hojas laterales).
 * Se colorea mediante `currentColor` (p. ej. `text-catalog-line` para la Var 1).
 */
export function NatureMapsMark({ size = 48, className = '' }: NatureMapsMarkProps) {
  const height = Math.round((size * 44) / 64);
  return (
    <svg
      width={size}
      height={height}
      viewBox="0 0 64 44"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Pin central con hueco circular */}
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M32 2C26.4 2 22 6.3 22 11.8c0 6.8 7.1 14.3 9.2 16.4a1.1 1.1 0 0 0 1.6 0C34.9 26.1 42 18.6 42 11.8 42 6.3 37.6 2 32 2Zm0 14.3a4.3 4.3 0 1 1 0-8.6 4.3 4.3 0 0 1 0 8.6Z"
        fill="currentColor"
      />
      {/* Hoja izquierda */}
      <path
        d="M12.5 18.5C7 19.3 3.4 24.4 4.3 30c.9 5.5 6 9.5 11.7 8.8 5.2-.6 9.2-5 10.6-9.8.3-1-.5-1.9-1.5-1.7-3.4.5-6.6-1-9.1-3.3-1.4-1.3-2.3-3.6-3.5-5.5Z"
        fill="currentColor"
      />
      {/* Hoja derecha */}
      <path
        d="M51.5 18.5c5.5.8 9.1 5.9 8.2 11.5-.9 5.5-6 9.5-11.7 8.8-5.2-.6-9.2-5-10.6-9.8-.3-1 .5-1.9 1.5-1.7 3.4.5 6.6-1 9.1-3.3 1.4-1.3 2.3-3.6 3.5-5.5Z"
        fill="currentColor"
      />
    </svg>
  );
}
