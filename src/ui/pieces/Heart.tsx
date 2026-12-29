/** The shortlist heart: outlined, or filled when saved (currentColor). */
export function Heart({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
      <path
        d="M12 20.3s-7.3-4.4-9.2-9A5 5 0 0 1 12 6.2a5 5 0 0 1 9.2 5.1c-1.9 4.6-9.2 9-9.2 9Z"
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}
