'use client';

export default function PrintButton() {
  return (
    <button type="button" className="rs-btn" onClick={() => window.print()}>
      Print sheet
    </button>
  );
}
