// A wall of boards. Drawn by hand for the module (the Hue set in icons.tsx is
// generated and has nothing like it), to the same 2px round stroke.

import type { IconProps } from "@/components/icons";

export function WallIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 22 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden={props.title ? undefined : true}
      role={props.title ? "img" : undefined}
      width={props.size ?? 20}
      height={props.size ?? 20}
      className={props.className}
      style={{ flexShrink: 0, ...props.style }}
    >
      {props.title ? <title>{props.title}</title> : null}
      <path
        d="M2 3.5C2 2.67 2.67 2 3.5 2H18.5C19.33 2 20 2.67 20 3.5V16.5C20 17.33 19.33 18 18.5 18H3.5C2.67 18 2 17.33 2 16.5V3.5ZM2 7.33H20M2 12.67H20M8 2V7.33M14 7.33V12.67M8 12.67V18"
        stroke="currentColor"
        strokeWidth={props.strokeWidth ?? 2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
