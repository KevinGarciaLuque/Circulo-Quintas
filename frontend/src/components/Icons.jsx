const Icon = ({ children, className = "size-4" }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

export const Play = (p) => <Icon {...p}><path d="M7 4.5v15l12-7.5z" fill="currentColor" /></Icon>;
export const Stop = (p) => <Icon {...p}><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" /></Icon>;
export const Left = (p) => <Icon {...p}><path d="m15 5-7 7 7 7" /></Icon>;
export const Right = (p) => <Icon {...p}><path d="m9 5 7 7-7 7" /></Icon>;
export const Chords = (p) => <Icon {...p}><path d="M9 18V5l11-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="17" cy="16" r="3" /></Icon>;
export const Swap = (p) => <Icon {...p}><path d="M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4" /></Icon>;
export const Fork = (p) => <Icon {...p}><path d="M8 3v7a4 4 0 0 0 8 0V3m-4 11v7" /></Icon>;
export const Target = (p) => <Icon {...p}><path d="M12 3a9 9 0 1 0 9 9M12 8a4 4 0 1 0 4 4m-4 0 9-9" /></Icon>;
export const Book = (p) => <Icon {...p}><path d="M5 4a2 2 0 0 1 2-2h12v17H7a2 2 0 0 0-2 2zm0 17V4m4 3h6" /></Icon>;
