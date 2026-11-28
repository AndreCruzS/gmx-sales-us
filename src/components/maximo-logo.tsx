// THE MAXIMO MARKS, as vectors. Traced 2026-11-28 from the artwork on
// maximowood.com (/logos/MAXIMO_NO_TAGLINE_LOGO_BLACK.svg and
// /logos/MAXIMO_MW_LOGO_YELLOW.svg, which are PNGs wrapped in SVG): real
// paths stay crisp at 18px in a nav bar and take the colour of their context.

const WORDMARK = "M1253 223L1361 324L1479 324L1312 169ZM2619 0L2619 22L2623 22L2624 4L2630 22L2638 21L2643 5L2644 22L2648 22L2648 0L2639 1L2634 18L2632 17L2628 1ZM2594 0L2594 4L2602 5L2602 22L2606 22L2606 5L2614 4L2614 0ZM2344 27L2312 50L2292 73L2275 104L2266 138L2265 178L2274 218L2293 253L2316 278L2343 297L2382 314L2426 323L2476 324L2512 319L2550 307L2583 289L2614 261L2632 234L2642 210L2648 179L2648 146L2644 122L2636 99L2619 70L2600 49L2576 31L2551 18L2514 6L2482 1L2448 0L2409 4L2372 14ZM2402 71L2442 61L2471 61L2490 64L2523 77L2536 86L2551 101L2561 116L2569 137L2572 156L2571 178L2565 200L2556 217L2533 241L2510 254L2488 261L2466 264L2437 263L2414 258L2391 248L2374 236L2360 221L2349 202L2343 183L2341 159L2345 134L2355 111L2362 101L2377 86ZM1640 0L1640 324L1722 324L1723 43L1858 324L1996 323L2130 43L2131 324L2213 324L2213 0L2068 0L1926 295L1785 1ZM1506 0L1506 324L1588 324L1588 0ZM625 324L707 324L745 245L956 245L994 324L1117 324L1466 0L1348 0L1245 96L1142 0L1024 0L1186 151L1053 274L922 1L780 0ZM850 25L929 187L928 189L772 188ZM0 0L0 324L81 324L82 43L217 324L355 324L490 43L491 324L572 324L572 0L427 1L286 295L145 1Z";
const MONOGRAM = "M0 744L0 1403L296 1402L583 804L870 1402L1166 1403L1166 744L998 744L997 1316L723 744L443 744L169 1316L168 744ZM0 0L0 659L168 659L169 87L443 659L723 659L997 87L998 659L1166 659L1166 0L870 1L583 599L296 1Z";

/** The MAXIMO wordmark. Sized by height; coloured by `currentColor`. */
export function MaximoWordmark({ height = 18 }: { height?: number }) {
  return (
    <svg
      viewBox="0 0 2649 325"
      height={height}
      width={(height * 2649) / 325}
      fill="currentColor"
      fillRule="evenodd"
      role="img"
      aria-label="Maximo"
    >
      <path d={WORDMARK} />
    </svg>
  );
}

/** The MW monogram. Sized by height; coloured by `currentColor`. */
export function MaximoMonogram({ size = 24 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 1167 1404"
      height={size}
      width={(size * 1167) / 1404}
      fill="currentColor"
      fillRule="evenodd"
      role="img"
      aria-label="Maximo"
    >
      <path d={MONOGRAM} />
    </svg>
  );
}

/** The brand's signature: the yellow MW on a graphite tile — the app icon,
    at the size of a nav bar. This is where the yellow lives in the chrome. */
export function MaximoBadge({ size = 28 }: { size?: number }) {
  return (
    <span className="brand-badge" style={{ width: size, height: size }} aria-hidden="true">
      <MaximoMonogram size={size * 0.5} />
    </span>
  );
}
