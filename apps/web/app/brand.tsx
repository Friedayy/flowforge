import Link from 'next/link';
export function Mark() {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" fill="currentColor">
      <path d="M3 7h34l-7 8H3zM3 19h23l-7 8H3zM3 31h12l-7 7H3z" />
    </svg>
  );
}

export function Brand() {
  return (
    <Link className="brand" href="/">
      <Mark />
      FlowForge
    </Link>
  );
}
