/**
 * Fortis Softwares and Services: owner of every feedback form (/feedback, /feedback-ped,
 * /athlete/feedback, app feedback). Keep in sync with frontend/mobile/src/lib/fortis-contact.ts.
 */
export const FORTIS_NAME = 'Fortis Softwares and Services';
export const FORTIS_EMAIL = 'fortis.technologies.saas@gmail.com';

export const FORTIS_PEOPLE = [
  { name: 'Akshay K', phone: '9483512676' },
  { name: 'Ganesh Raju Angadi', phone: '9986094984' },
] as const;

/** Opens a WhatsApp chat with an Indian 10-digit number */
export const whatsappUrl = (phone: string) => `https://wa.me/91${phone}`;
export const mailtoUrl = (subject = 'Feedback – Dr. ACS AURA 2026') => `mailto:${FORTIS_EMAIL}?subject=${encodeURIComponent(subject)}`;
