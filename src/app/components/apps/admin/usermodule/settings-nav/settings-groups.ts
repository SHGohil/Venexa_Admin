/**
 * Every settings screen, in groups of related ones: the one list behind the settings overview (`/settings`) and the related-settings
 * strip on each page. Titles and permissions are the menu's own (`NavService`); the sentence says what the screen changes.
 * The menu keeps its own order (the setup checklist's, T34). A new settings screen goes in the menu and here.
 */
/** `words`: everyday words people look for it by, never shown (SET-01). `alsoPermission`: further permissions the page's data needs; the link shows only with all of them (CON-5). */
export interface SettingsLink { path: string; title: string; permission: string; alsoPermission?: string[]; icon: string; text: string; words: string; }
export interface SettingsGroup { name: string; text: string; links: SettingsLink[]; }

export const SETTINGS_GROUPS: SettingsGroup[] = [
  { name: 'Your venue', text: 'The business, its halls and slots, and the dates and tasks every event shares.', links: [
    { path: '/settings/setup', title: 'Getting set up', permission: 'settings.manage', icon: 'list-check', text: 'What a new venue needs before its first booking, step by step, and the parts of TithiBook you use.',
      words: 'start begin first steps modules parts switch on off' },
    { path: '/settings/business', title: 'Business profile', permission: 'settings.manage', icon: 'briefcase', text: 'Name, address, GST and PAN, logo, document numbers, quote validity and hold length, bank details.',
      words: 'company hotel contact phone email website tax taxes gstin state code invoice number receipt prefix numbering series financial year terms conditions tentative days account ifsc upi e-invoice einvoice irn advance voucher' },
    { path: '/settings/master-data', title: 'Master data', permission: 'lookups.manage', icon: 'database', text: 'Venues, time slots, food and event types, payment modes, dishes, lead sources and lost reasons.',
      words: 'hall lawn room timing breakfast lunch dinner menu cuisine veg cash cheque upi card source referral reason occasion add list' },
    { path: '/settings/rooms', title: 'Rooms', permission: 'lookups.manage', icon: 'layers', text: 'Halls sold in parts, and the setup and clearing-up time kept free around events.',
      words: 'hall partition combine combined split buffer gap cleaning decoration room' },
    { path: '/settings/specials', title: 'Special dates', permission: 'specialdates.view', alsoPermission: ['calendar.view'], icon: 'gift', text: 'Festivals and peak days, marked on the calendar so sellers see them when quoting.',
      words: 'holiday holidays festival muhurat auspicious wedding public' },
    { path: '/settings/checklist', title: 'Standard checklist', permission: 'operations.view', icon: 'list', text: 'The tasks every event needs, added to an event in one click.',
      words: 'task todo to-do preparation' },
  ] },
  { name: 'Prices and policies', text: 'What you charge and what is kept when a booking is cancelled.', links: [
    { path: '/settings/rate-card', title: 'Rate card', permission: 'quotes.view', icon: 'tag', text: 'Everything you charge for, with its price and GST rate.',
      words: 'tax taxes hsn sac rates charges cost items menu per plate amount' },
    { path: '/settings/pricing', title: 'Packages and seasons', permission: 'quotes.view', icon: 'package', text: 'Ready-made bundles, and seasonal price changes for new quote lines.',
      words: 'discount discounts offer deal peak off-season weekend weekday surcharge increase rate combo' },
    { path: '/settings/cancellation', title: 'Cancellation policy', permission: 'settings.manage', icon: 'percent', text: 'How much of a booking is kept when it is cancelled, by days before the event.',
      words: 'cancelled refund refunds charge charges fee penalty rules terms' },
  ] },
  { name: 'Customers and messages', text: 'What customers see and receive, and what happens by itself.', links: [
    { path: '/settings/portal', title: 'Customer portal', permission: 'settings.manage', icon: 'globe', text: 'The private link where customers view, accept and pay, and the advance that confirms a booking.',
      words: 'online payment payments gateway deposit percent sign quote' },
    { path: '/settings/public-enquiry', title: 'Website enquiries', permission: 'settings.manage', icon: 'monitor', text: 'The public page with free dates and an enquiry form, and who is told when one arrives.',
      words: 'web site form embed iframe lead leads whatsapp online availability' },
    { path: '/settings/documents', title: 'Documents and email', permission: 'settings.manage', icon: 'mail', text: 'Emailing quotes, invoices and receipts, and the wording of the booking agreement.',
      words: 'mail sender reply contract terms conditions signature pdf send' },
    { path: '/settings/automations', title: 'Automations', permission: 'settings.manage', icon: 'zap', text: 'First follow-ups, alerts for untouched enquiries, and reminders to customers.',
      words: 'automatic reminder follow-up followup whatsapp message messages notification notifications alert expiry hold quote' },
    { path: '/settings/assistant', title: 'Assistant settings', permission: 'settings.manage', icon: 'sliders', text: 'Switch the assistant on or off, its house style, and what leaves the system.',
      words: 'ai artificial intelligence suggestions drafts tone' },
  ] },
  { name: 'Data and records', text: 'Your accountant\'s books, bringing data in, and how long details are kept.', links: [
    { path: '/settings/accounting', title: 'Accounting and calendar', permission: 'settings.manage', icon: 'link', text: 'Account names for the Tally export, and the team calendar link.',
      words: 'accounts ledger ledgers tax taxes tds bank google outlook ical sync subscribe feed deposit vendor' },
    { path: '/settings/import', title: 'Import from Excel', permission: 'settings.manage', icon: 'upload', text: 'Bring in customers, the rate card and bookings from a spreadsheet, checked first.',
      words: 'upload csv xlsx file migrate old data' },
    { path: '/settings/privacy', title: 'Privacy', permission: 'settings.manage', icon: 'lock', text: 'The privacy notice, how long details are kept, and clearing what is past that time.',
      words: 'dpdp delete erase personal retention consent anonymise gdpr data' },
  ] },
  { name: 'Administration', text: 'Who can sign in, what each role may do, and the record of changes.', links: [
    { path: '/settings/users', title: 'Users', permission: 'users.view', icon: 'user', text: 'People who can sign in, their roles, exceptions for one person, handing over and switching off.',
      words: 'staff employee team member login account password reset unlock locked permission permissions access two-step add new left leave mobile' },
    { path: '/settings/roles', title: 'Roles', permission: 'roles.manage', icon: 'shield', text: 'Named sets of permissions, and the standard roles to start from.',
      words: 'permission access rights allow deny manager sales accounts staff team' },
    { path: '/settings/audit', title: 'Access log', permission: 'audit.view', icon: 'eye', text: 'Who changed which role, permission, user or setting, and when.',
      words: 'audit history activity trail changes security' },
  ] },
];

/** Words that say nothing about which setting is meant: "change the logo" is a search for the logo. */
const FILLERS = new Set(['a', 'an', 'the', 'my', 'our', 'of', 'for', 'to', 'in', 'on', 'and', 'or', 'how', 'do', 'i', 'where', 'is', 'change', 'edit', 'set', 'setting', 'settings']);

/**
 * True when every word typed is somewhere in the screen's title, sentence, group or everyday words, in any order (SET-01, 1 Jan 2027:
 * the whole text was looked for in one piece, so "GST number" and "cancel booking" found nothing).
 */
export function settingMatches(link: SettingsLink, group: string, typed: string): boolean {
  const all = typed.toLowerCase().split(/[\s,.;:?!&/]+/).filter(Boolean);
  const telling = all.filter(w => !FILLERS.has(w));
  const shown = `${link.title} ${link.text} ${group}`.toLowerCase();
  const text = `${shown} ${link.words}`;
  // "holidays" and "logos" find the one-word form as well; an everyday word counts from its beginning ("tax", not "syntax")
  const has = (w: string) => shown.includes(w) || ` ${text}`.includes(` ${w}`);
  return (telling.length ? telling : all).every(w => has(w) || (w.length > 3 && w.endsWith('s') && has(w.slice(0, -1))));
}

/** Every permission that opens at least one settings screen: the overview is for anyone holding one of them. */
export const SETTINGS_PERMISSIONS = [...new Set(SETTINGS_GROUPS.flatMap(g => g.links.map(l => l.permission)))];
