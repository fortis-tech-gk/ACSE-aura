'use client';

export default function PrintButton() {
  return (
    <button type="button" className="ac-btn" onClick={() => window.print()}>
      Print
    </button>
  );
}
