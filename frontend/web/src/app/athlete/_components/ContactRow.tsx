import React from 'react';
import type { Contact } from '@/lib/athlete-app/meet-info';
import { telHref, whatsAppHref } from '@/lib/athlete-app/misc';
import { Icon, colors } from './ui';

/** "90924 26883" */
function pretty(phone: string): string {
  return phone.length === 10 ? `${phone.slice(0, 5)} ${phone.slice(5)}` : phone;
}

/** One person: role, name, number, and Call (+ WhatsApp) buttons. Without a number it says "coming soon". */
export function ContactRow({ contact, whatsappText, whatsapp = false }: { contact: Contact; whatsappText?: string; whatsapp?: boolean }) {
  const has = !!contact.phone;
  return (
    <div className="aa-contact">
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="aa-contact-role">{contact.role}</div>
        <div className="aa-contact-name">{contact.name || 'Details coming soon'}</div>
        {has ? <div className="aa-contact-phone">{pretty(contact.phone)}</div> : null}
      </div>
      {has ? (
        <div style={{ display: 'flex', gap: 8 }}>
          {whatsapp ? (
            <a href={whatsAppHref(contact.phone, whatsappText)} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${contact.name}`} className="aa-round-btn" style={{ background: colors.greenSoft }}>
              <Icon name="chat" size={20} color={colors.green} />
            </a>
          ) : null}
          <a href={telHref(contact.phone)} aria-label={`Call ${contact.name}`} className="aa-round-btn" style={{ background: colors.navy }}>
            <Icon name="phone" size={20} color={colors.goldBright} />
          </a>
        </div>
      ) : null}
    </div>
  );
}
