export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" className={className} aria-hidden>
      <rect width="28" height="28" rx="8" fill="#FCC800" />
      <path
        d="M14 5.5l2.4 5.6 6.1.5-4.6 4 1.4 5.9L14 18.4l-5.3 3.1 1.4-5.9-4.6-4 6.1-.5z"
        fill="#16171B"
      />
    </svg>
  );
}
