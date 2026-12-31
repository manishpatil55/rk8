/** a tick that draws itself when it appears */
export function Check({ size = 20, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24" width={size} height={size} aria-hidden className={`rk8-check shrink-0 ${className}`}
      fill="none" stroke="currentColor" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round"
    >
      <path pathLength={1} d="M4.500 12.800l5 5L19.500 7" />
    </svg>
  );
}
