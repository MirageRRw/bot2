// Outils communs aux modules du bot : appels au site, salons configurables (/config), dates, droits.
import { MessageFlags, PermissionFlagsBits as P } from 'discord.js';

const env = process.env;
export const EPH = MessageFlags.Ephemeral;
export const state = { client: null };
export const SITE_URL = (env.SITE_URL || '').replace(/\/+$/, '');
export const API_KEY = env.BOT_API_KEY || '';
export const GUILD_ID = env.GUILD_ID || '';
export const STAFF_ROLE = env.STAFF_ROLE_ID || '';
export const EMPLOYEE_ROLE = env.EMPLOYEE_ROLE_ID || '';
export const MESSAGE_CONTENT = env.MESSAGE_CONTENT === '1';

export const guild = () => state.client?.guilds.cache.get(GUILD_ID);

/** Appel de l'API du site (toujours renvoie un objet { ok, ... }). */
export async function site(body) {
  try {
    const r = await fetch(SITE_URL + '/api-bot', { method: 'POST', signal: AbortSignal.timeout(12000),
      headers: { 'Content-Type': 'application/json', 'x-api-key': API_KEY }, body: JSON.stringify(body) });
    return await r.json().catch(() => ({ ok: false, error: 'Réponse illisible (HTTP ' + r.status + ')' }));
  } catch (err) { return { ok: false, error: 'Site injoignable : ' + err.message }; }
}
export const siteErr = (res) => ({
  not_found: "cette personne n'a pas encore de compte sur le site (elle ne s'est jamais connectée avec Discord)",
  not_approved: "ta fiche n'est pas encore validée sur le site", fired: "l'accès au site a été retiré",
  forbidden: "ton grade n'a pas accès à cette fonction (mêmes droits que sur le site)", not_pending: "la fiche n'est pas en attente", owner: 'compte propriétaire protégé',
}[res.error] ?? res.error ?? 'erreur inconnue');

// ----- salons et rôles configurables avec /config (stockés sur le site, valeurs par défaut = variables Railway) -----
export const cfg = {};
const DEFAULTS = {
  logs: env.LOG_CHANNEL_ID, sanctions: env.SANCTIONS_CHANNEL_ID || '1554230568600997938', rapports: env.REPORTS_CHANNEL_ID || '1554230565689888910',
  rc: env.RC_CHANNEL_ID, avis: env.AVIS_CHANNEL_ID, bienvenue: env.WELCOME_CHANNEL_ID, radio: env.RADIO_CHANNEL_ID,
  service: env.SERVICE_CHANNEL_ID, annonces: env.ANNONCES_CHANNEL_ID, client_role: env.CLIENT_ROLE_ID,
};
export const CONFIG_KEYS = Object.keys(DEFAULTS);
export const chanId = (k) => cfg[k] || DEFAULTS[k] || '';
export async function loadConfig() { const r = await site({ action: 'bot_config_get' }); if (r.ok) Object.assign(cfg, r.config); }
export async function chan(g, k) { const id = chanId(k); return id && g ? g.channels.fetch(id).catch(() => null) : null; }

// ----- catalogue en mémoire (autocomplétion instantanée) -----
export const catalogue = { boats: [], locs: [], prices: { cle: 500, carte: 1000, oxy: 750 } };
export async function refreshCatalogue() {
  const r = await site({ action: 'catalogue_get' });
  if (r.ok) { catalogue.boats = r.boats; catalogue.locs = r.locs; catalogue.prices = r.prices; }
}
export const suggest = (list, q) => list.filter((b) => b.nom.toLowerCase().includes(String(q ?? '').toLowerCase())).slice(0, 25).map((b) => ({ name: b.nom.slice(0, 100), value: b.nom.slice(0, 100) }));

// ----- droits -----
export const isStaff = (i) => i.member.roles.cache.has(STAFF_ROLE) || i.memberPermissions.has(P.Administrator);
export const DENIED = { content: '⛔ Réservé à la direction.', flags: EPH };

// ----- textes, dates -----
export const norm = (s) => String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
export const money = (n) => new Intl.NumberFormat('fr-FR').format(Math.round(Number(n) || 0)) + ' $';
export const fmtDur = (ms) => { const m = Math.round((ms || 0) / 60000); return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` : `${m} min`; };
export const frDate = (d) => (/^(\d{4})-(\d{2})-(\d{2})/.test(d ?? '') ? String(d).slice(0, 10).split('-').reverse().join('/') : d || '—');
export const parisToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
const addDays = (s, n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const validDate = (y, m, d) => { const x = new Date(Date.UTC(y, m - 1, d)); return x.getUTCFullYear() === y && x.getUTCMonth() === m - 1 && x.getUTCDate() === d; };
/** « 25/12/2026 », « 25/12/26 », « 25/12 », « aujourd'hui », « demain », « après-demain » → AAAA-MM-JJ (ou null). */
export function parseDate(str) {
  const s = norm(str ?? '');
  if (!s) return null;
  if (['aujourdhui', 'auj', 'today'].includes(s)) return parisToday();
  if (s === 'demain') return addDays(parisToday(), 1);
  if (s === 'apresdemain') return addDays(parisToday(), 2);
  const m = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2}|\d{4}))?$/.exec(String(str).trim());
  if (!m) return null;
  let y = m[3] ? Number(m[3]) : Number(parisToday().slice(0, 4)); if (y < 100) y += 2000;
  return validDate(y, Number(m[2]), Number(m[1])) ? `${y}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}` : null;
}
/** « 21:30 », « 21h30 », « 21h », « 9h05 » → HH:MM (ou null). */
export function parseTime(str) {
  const m = /^(\d{1,2})\s*[:hH]\s*(\d{2})?$/.exec(String(str ?? '').trim());
  if (!m || Number(m[1]) > 23 || Number(m[2] ?? 0) > 59) return null;
  return `${String(m[1]).padStart(2, '0')}:${m[2] ?? '00'}`;
}
export const hexColor = (s, fallback = 0x2F6FDE) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(s ?? '').trim()); return m ? parseInt(m[1], 16) : fallback; };
export const isUrl = (s) => /^https?:\/\/\S+$/i.test(String(s ?? '').trim());

/** MP best-effort (ignoré si la personne a fermé ses messages privés). */
export async function dm(userId, payload) {
  try { const u = await state.client.users.fetch(userId); await u.send(payload); return true; } catch { return false; }
}
export async function logToChannel(embed) {
  const ch = await chan(guild(), 'logs');
  if (ch) await ch.send({ embeds: [embed], allowedMentions: { parse: [] } }).catch(() => {});
}
