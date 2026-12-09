import { FORTIS_EMAIL, FORTIS_NAME, FORTIS_PEOPLE, mailtoUrl, whatsappUrl } from '@/lib/fortis-contact';

/**
 * "This form belongs to Fortis" card with WhatsApp (wa.me) and email (mailto) links.
 * Inline styles so it looks the same on /feedback (info-page) and in the /athlete app shell.
 */
const box: React.CSSProperties = {
  background: '#fff',
  border: '1px solid #e2e8f0',
  borderRadius: 14,
  padding: '16px 18px',
  margin: '0 0 14px',
  color: '#0f172a',
};
const link: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  borderRadius: 10,
  padding: '8px 12px',
  fontWeight: 800,
  fontSize: 14,
  textDecoration: 'none',
};

export function FortisContact({ title = 'This feedback goes to Fortis' }: { title?: string }) {
  return (
    <section style={box} aria-label={`Contact ${FORTIS_NAME}`}>
      <div style={{ fontWeight: 900, fontSize: 16, color: '#0f1e3d' }}>{title}</div>
      <p style={{ margin: '6px 0 12px', fontSize: 14, lineHeight: 1.55, color: '#475569' }}>
        This feedback form belongs to <b>{FORTIS_NAME}</b>, the tech team behind the registration website, live results and the AURA apps, not to the
        college. For any problem, message us on WhatsApp or email us.
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {FORTIS_PEOPLE.map((p) => (
          <div key={p.phone} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 800 }}>
              {p.name} <span style={{ fontWeight: 600, color: '#64748b' }}>· {p.phone}</span>
            </span>
            <a href={whatsappUrl(p.phone)} target="_blank" rel="noopener noreferrer" style={{ ...link, background: '#dcfce7', color: '#166534' }}>
              WhatsApp
            </a>
          </div>
        ))}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ fontWeight: 600, color: '#334155', wordBreak: 'break-all' }}>{FORTIS_EMAIL}</span>
          <a href={mailtoUrl()} style={{ ...link, background: '#e0e7ff', color: '#1e3a8a' }}>
            Email
          </a>
        </div>
      </div>
    </section>
  );
}
