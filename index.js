var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// index.js
import http from "node:http";
import { timingSafeEqual } from "node:crypto";
import {
  Client,
  GatewayIntentBits,
  ChannelType as ChannelType4,
  PermissionFlagsBits as P5,
  EmbedBuilder as EmbedBuilder6,
  ActionRowBuilder as ActionRowBuilder3,
  ButtonBuilder as ButtonBuilder2,
  ButtonStyle as ButtonStyle2,
  ModalBuilder as ModalBuilder2,
  TextInputBuilder as TextInputBuilder2,
  TextInputStyle as TextInputStyle2,
  SlashCommandBuilder as SlashCommandBuilder6,
  MessageFlags as MessageFlags2,
  Partials
} from "discord.js";

// lib.js
import { MessageFlags, PermissionFlagsBits as P } from "discord.js";
var env = process.env;
var EPH = 0;
var state = { client: null };
var SITE_URL = (env.SITE_URL || "").replace(/\/+$/, "");
var API_KEY = env.BOT_API_KEY || "";
var GUILD_ID = env.GUILD_ID || "";
var STAFF_ROLE = env.STAFF_ROLE_ID || "";
var EMPLOYEE_ROLE = env.EMPLOYEE_ROLE_ID || "";
var MESSAGE_CONTENT = env.MESSAGE_CONTENT === "1";
var guild = () => state.client?.guilds.cache.get(GUILD_ID);
async function site(body) {
  try {
    const r = await fetch(SITE_URL + "/api-bot", {
      method: "POST",
      signal: AbortSignal.timeout(12e3),
      headers: { "Content-Type": "application/json", "x-api-key": API_KEY },
      body: JSON.stringify(body)
    });
    return await r.json().catch(() => ({ ok: false, error: "R\xE9ponse illisible (HTTP " + r.status + ")" }));
  } catch (err) {
    return { ok: false, error: "Site injoignable : " + err.message };
  }
}
var siteErr = (res) => ({
  not_found: "cette personne n'a pas encore de compte sur le site (elle ne s'est jamais connect\xE9e avec Discord)",
  not_approved: "ta fiche n'est pas encore valid\xE9e sur le site",
  fired: "l'acc\xE8s au site a \xE9t\xE9 retir\xE9",
  forbidden: "ton grade n'a pas acc\xE8s \xE0 cette fonction (m\xEAmes droits que sur le site)",
  not_pending: "la fiche n'est pas en attente",
  owner: "compte propri\xE9taire prot\xE9g\xE9"
})[res.error] ?? res.error ?? "erreur inconnue";
var cfg = {};
var DEFAULTS = {
  logs: env.LOG_CHANNEL_ID,
  statut: env.STATUS_CHANNEL_ID,
  monitoring: env.MONITOR_CHANNEL_ID || "1576278963674816563",
  sanctions: env.SANCTIONS_CHANNEL_ID || "1554230568600997938",
  rapports: env.REPORTS_CHANNEL_ID || "1554230565689888910",
  rc: env.RC_CHANNEL_ID,
  avis: env.AVIS_CHANNEL_ID,
  bienvenue: env.WELCOME_CHANNEL_ID,
  radio: env.RADIO_CHANNEL_ID,
  service: env.SERVICE_CHANNEL_ID,
  annonces: env.ANNONCES_CHANNEL_ID,
  client_role: env.CLIENT_ROLE_ID
};
var CONFIG_KEYS = Object.keys(DEFAULTS);
var chanId = (k) => cfg[k] || DEFAULTS[k] || "";
async function loadConfig() {
  const r = await site({ action: "bot_config_get" });
  if (r.ok) Object.assign(cfg, r.config);
}
async function chan(g, k) {
  const id = chanId(k);
  return id && g ? g.channels.fetch(id).catch(() => null) : null;
}
var catalogue = { boats: [], locs: [], prices: { cle: 500, carte: 1e3, oxy: 750 } };
async function refreshCatalogue() {
  const r = await site({ action: "catalogue_get" });
  if (r.ok) {
    catalogue.boats = r.boats;
    catalogue.locs = r.locs;
    catalogue.prices = r.prices;
  }
}
var suggest = (list, q) => list.filter((b) => b.nom.toLowerCase().includes(String(q ?? "").toLowerCase())).slice(0, 25).map((b) => ({ name: b.nom.slice(0, 100), value: b.nom.slice(0, 100) }));
var isStaff = (i) => i.member.roles.cache.has(STAFF_ROLE) || i.memberPermissions.has(P.Administrator);
var DENIED = { content: "\u26D4 R\xE9serv\xE9 \xE0 la direction.", flags: EPH };
var norm = (s) => String(s).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "");
var money = (n) => new Intl.NumberFormat("fr-FR").format(Math.round(Number(n) || 0)) + " $";
var fmtDur = (ms) => {
  const m = Math.round((ms || 0) / 6e4);
  return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}` : `${m} min`;
};
var frDate = (d) => /^(\d{4})-(\d{2})-(\d{2})/.test(d ?? "") ? String(d).slice(0, 10).split("-").reverse().join("/") : d || "\u2014";
var parisToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(/* @__PURE__ */ new Date());
var addDays = (s, n) => {
  const d = /* @__PURE__ */ new Date(s + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
var validDate = (y, m, d) => {
  const x = new Date(Date.UTC(y, m - 1, d));
  return x.getUTCFullYear() === y && x.getUTCMonth() === m - 1 && x.getUTCDate() === d;
};
function parseDate(str) {
  const s = norm(str ?? "");
  if (!s) return null;
  if (["aujourdhui", "auj", "today"].includes(s)) return parisToday();
  if (s === "demain") return addDays(parisToday(), 1);
  if (s === "apresdemain") return addDays(parisToday(), 2);
  const m = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2}|\d{4}))?$/.exec(String(str).trim());
  if (!m) return null;
  let y = m[3] ? Number(m[3]) : Number(parisToday().slice(0, 4));
  if (y < 100) y += 2e3;
  return validDate(y, Number(m[2]), Number(m[1])) ? `${y}-${String(m[2]).padStart(2, "0")}-${String(m[1]).padStart(2, "0")}` : null;
}
function parseTime(str) {
  const m = /^(\d{1,2})\s*[:hH]\s*(\d{2})?$/.exec(String(str ?? "").trim());
  if (!m || Number(m[1]) > 23 || Number(m[2] ?? 0) > 59) return null;
  return `${String(m[1]).padStart(2, "0")}:${m[2] ?? "00"}`;
}
var hexColor = (s, fallback = 3108830) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(s ?? "").trim());
  return m ? parseInt(m[1], 16) : fallback;
};
var isUrl = (s) => /^https?:\/\/\S+$/i.test(String(s ?? "").trim());
async function dm(userId, payload) {
  try {
    const u = await state.client.users.fetch(userId);
    await u.send(payload);
    return true;
  } catch {
    return false;
  }
}
async function logToChannel(embed) {
  const ch = await chan(guild(), "logs");
  if (ch) await ch.send({ embeds: [embed], allowedMentions: { parse: [] } }).catch(() => {
  });
}

// m-site.js
var m_site_exports = {};
__export(m_site_exports, {
  commands: () => commands,
  interaction: () => interaction,
  postAnnonce: () => postAnnonce,
  postService: () => postService,
  start: () => start
});
import { SlashCommandBuilder, EmbedBuilder } from "discord.js";
var GRADES = ["Patron", "Co-patron", "Ressources Humaines", "Manager", "M\xE9canicien Naval", "Vendeur confirm\xE9", "Vendeur en test"];
var STATUTS = { approved: "Valid\xE9e", pending: "En attente", refused: "Refus\xE9e", fiche: "Pas encore remplie", fired: "Vir\xE9" };
var BLUE = 3108830;
var fail = (i, res) => i.editReply((res.error === "forbidden" ? "\u26D4 " : "\u26A0\uFE0F ") + siteErr(res) + (/[.!?]$/.test(siteErr(res)) ? "" : "."));
var strOpt = (o, name, desc, req = false) => o.setName(name).setDescription(desc).setRequired(req);
var commands = [
  new SlashCommandBuilder().setName("clockin").setDescription("Prendre ton service"),
  new SlashCommandBuilder().setName("clockout").setDescription("Terminer ton service"),
  new SlashCommandBuilder().setName("compte").setDescription("Ton compte : fiche, t\xE9l\xE9phone, heures de service").addStringOption((o) => strOpt(o, "telephone", "Ton num\xE9ro de t\xE9l\xE9phone (pour le modifier)").setMaxLength(20)),
  new SlashCommandBuilder().setName("vente").setDescription("Enregistre une vente de bateau").addStringOption((o) => strOpt(o, "bateau", "Le bateau vendu", true).setAutocomplete(true)).addStringOption((o) => strOpt(o, "client", "Nom du client", true).setMaxLength(120)).addStringOption((o) => strOpt(o, "statut", "Statut (Vendu par d\xE9faut)").addChoices(
    { name: "Vendu", value: "Vendu" },
    { name: "Offre", value: "Offre" },
    { name: "Compromis", value: "Compromis" },
    { name: "Annul\xE9e", value: "Annul\xE9e" }
  )),
  new SlashCommandBuilder().setName("facture").setDescription("Facture double de cl\xE9, carte grise ou bouteilles d\u2019oxyg\xE8ne").addStringOption((o) => strOpt(o, "client", "Nom du client", true).setMaxLength(120)).addIntegerOption((o) => o.setName("cle").setDescription("Nombre de doubles de cl\xE9").setMinValue(0).setMaxValue(99)).addIntegerOption((o) => o.setName("carte").setDescription("Nombre de changements de carte grise").setMinValue(0).setMaxValue(99)).addIntegerOption((o) => o.setName("oxygene").setDescription("Nombre de bouteilles d'oxyg\xE8ne").setMinValue(0).setMaxValue(99)),
  new SlashCommandBuilder().setName("location").setDescription("Enregistre une location de bateau").addStringOption((o) => strOpt(o, "bateau", "Le bateau lou\xE9", true).setAutocomplete(true)).addStringOption((o) => strOpt(o, "locataire", "Nom du locataire", true).setMaxLength(120)).addStringOption((o) => strOpt(o, "debut", "D\xE9but (JJ/MM/AAAA ou \xAB demain \xBB), aujourd\u2019hui par d\xE9faut")).addStringOption((o) => strOpt(o, "fin", "Fin (JJ/MM/AAAA)")).addStringOption((o) => strOpt(o, "statut", "Statut (En cours par d\xE9faut)").addChoices(
    { name: "\xC0 venir", value: "\xC0 venir" },
    { name: "En cours", value: "En cours" },
    { name: "Termin\xE9e", value: "Termin\xE9e" }
  )),
  new SlashCommandBuilder().setName("absence").setDescription("D\xE9clare une absence").addStringOption((o) => strOpt(o, "type", "Type d\u2019absence", true).addChoices(
    { name: "Cong\xE9 pay\xE9", value: "Cong\xE9 pay\xE9" },
    { name: "Maladie", value: "Maladie" },
    { name: "Sans solde", value: "Sans solde" },
    { name: "Autre", value: "Autre" }
  )).addStringOption((o) => strOpt(o, "du", "Premier jour (JJ/MM/AAAA ou \xAB demain \xBB)", true)).addStringOption((o) => strOpt(o, "au", "Dernier jour (JJ/MM/AAAA)", true)),
  new SlashCommandBuilder().setName("note").setDescription("Envoie une note de frais").addStringOption((o) => strOpt(o, "motif", "Motif de la d\xE9pense", true).setMaxLength(200)).addNumberOption((o) => o.setName("montant").setDescription("Montant en $").setRequired(true).setMinValue(1)),
  new SlashCommandBuilder().setName("prestations").setDescription("Les prestations disponibles et leurs prix"),
  new SlashCommandBuilder().setName("aide").setDescription("Liste toutes les commandes du bot et \xE0 quoi elles servent"),
  new SlashCommandBuilder().setName("effectif").setDescription("Liste l'effectif de l'entreprise"),
  new SlashCommandBuilder().setName("fiche").setDescription("Affiche une fiche employ\xE9 (la tienne par d\xE9faut)").addUserOption((o) => o.setName("membre").setDescription("Employ\xE9 (r\xE9serv\xE9 \xE0 la direction)")),
  new SlashCommandBuilder().setName("grade").setDescription("Change le grade d'un employ\xE9 (site + r\xF4le Discord)").addUserOption((o) => o.setName("membre").setDescription("L'employ\xE9").setRequired(true)).addStringOption((o) => strOpt(o, "grade", "Nouveau grade", true).addChoices(...GRADES.map((g) => ({ name: g, value: g })))),
  new SlashCommandBuilder().setName("catalogue").setDescription("Catalogue des bateaux et des prix").addSubcommand((s) => s.setName("voir").setDescription("Voir les bateaux, les prix et les locations")).addSubcommand((s) => s.setName("modifier").setDescription("Modifier un bateau (direction)").addStringOption((o) => strOpt(o, "bateau", "Le bateau", true).setAutocomplete(true)).addNumberOption((o) => o.setName("prix").setDescription("Prix total").setMinValue(0)).addNumberOption((o) => o.setName("marge").setDescription("Marge = argent ajout\xE9 \xE0 l'entreprise").setMinValue(0)).addNumberOption((o) => o.setName("coffre").setDescription("Capacit\xE9 du coffre (kg)").setMinValue(0))).addSubcommand((s) => s.setName("prix").setDescription("Modifier les prix des factures (direction)").addNumberOption((o) => o.setName("cle").setDescription("Double de cl\xE9").setMinValue(0)).addNumberOption((o) => o.setName("carte").setDescription("Changement de carte grise").setMinValue(0)).addNumberOption((o) => o.setName("oxygene").setDescription("Bouteille d'oxyg\xE8ne (l'unit\xE9)").setMinValue(0))),
  new SlashCommandBuilder().setName("stats").setDescription("Tes ventes et tes heures de la semaine").addUserOption((o) => o.setName("membre").setDescription("Employ\xE9 (r\xE9serv\xE9 \xE0 la direction)")),
  new SlashCommandBuilder().setName("logs").setDescription("Derniers \xE9v\xE8nements du site").addIntegerOption((o) => o.setName("nombre").setDescription("Combien (10 par d\xE9faut)").setMinValue(1).setMaxValue(25)),
  new SlashCommandBuilder().setName("annonce").setDescription("Publie une annonce (site + Discord)").addStringOption((o) => strOpt(o, "titre", "Titre de l'annonce", true).setMaxLength(120)).addStringOption((o) => strOpt(o, "texte", "Texte de l'annonce", true).setMaxLength(1800)).addBooleanOption((o) => o.setName("ping").setDescription("Mentionner @everyone"))
];
var ficheEmbed = (r, self) => {
  const e = new EmbedBuilder().setColor(BLUE).setTitle(`\u{1F464} ${r.name}`).addFields(
    { name: "Grade", value: r.grade || "\u2014", inline: true },
    { name: "Fiche", value: STATUTS[r.status] ?? r.status, inline: true },
    { name: "T\xE9l\xE9phone", value: r.phone || "\u2014", inline: true },
    { name: "Heures cette semaine", value: fmtDur(r.week_ms), inline: true },
    { name: "Sanctions", value: String(r.sanctions_count), inline: true }
  );
  if (r.profile) e.addFields({ name: "Identit\xE9", value: `${r.profile.prenom ?? ""} ${r.profile.nom ?? ""} \xB7 n\xE9(e) le ${frDate(r.profile.naissance)}`.trim() });
  if (r.sanctions?.length) e.addFields({ name: "Derni\xE8res sanctions", value: r.sanctions.map((s) => `\u2022 ${s.type} \xB7 ${s.reason}`.slice(0, 200)).join("\n") });
  return e.addFields({ name: "Site", value: `[${self ? "Mon compte" : "Fiche"}](${SITE_URL}${self ? "/compte" : "/fiches#" + r.uid})` });
};
async function postService(g, userId, on, ms, auto = false) {
  const ch = await chan(g, "service");
  if (!ch || !userId) return;
  const e = new EmbedBuilder().setColor(on ? 1276491 : 11740702).setTitle(on ? "\u{1F7E2} Prise de service" : "\u{1F534} Fin de service").setTimestamp().setDescription(`<@${userId}>` + (on ? "" : ` \xB7 dur\xE9e **${fmtDur(ms)}**`) + (auto ? "\n\u23F1\uFE0F Ferm\xE9 automatiquement apr\xE8s 6 h." : ""));
  await ch.send({ embeds: [e], allowedMentions: { parse: [] } }).catch(() => {
  });
}
async function postAnnonce(g, { title, body, by, ping }) {
  const ch = await chan(g, "annonces");
  if (!ch) return false;
  const e = new EmbedBuilder().setColor(15114496).setTitle(`\u{1F4E2} ${title}`).setDescription(body).setFooter({ text: `Annonce de ${by}` }).setTimestamp();
  await ch.send({ content: ping ? "@everyone" : void 0, embeds: [e], allowedMentions: ping ? { parse: ["everyone"] } : { parse: [] } });
  return ch;
}
async function clock(i, on) {
  const res = await site({ action: "service", discord_id: i.user.id, mode: on ? "on" : "off" });
  if (!res.ok) return fail(i, res);
  if (res.state === "already_on") return i.editReply(`\u2139\uFE0F Tu es d\xE9j\xE0 en service depuis <t:${Math.floor(res.since / 1e3)}:R>.`);
  if (res.state === "already_off") return i.editReply("\u2139\uFE0F Tu n'es pas en service.");
  await postService(i.guild, i.user.id, on, res.ms);
  return i.editReply(on ? "\u{1F7E2} Tu es en service. Pense \xE0 faire /clockout (ou le bouton du site) \xE0 la fin." : `\u{1F534} Fin de service enregistr\xE9e : **${fmtDur(res.ms)}**.`);
}
var handlers = {
  clockin: (i) => clock(i, true),
  clockout: (i) => clock(i, false),
  async compte(i) {
    const phone = i.options.getString("telephone");
    if (phone) {
      const r2 = await site({ action: "cmd_phone", as: i.user.id, phone });
      if (!r2.ok) return fail(i, r2);
    }
    const r = await site({ action: "cmd_fiche", as: i.user.id });
    return r.ok ? i.editReply({ content: phone ? "\u2705 Num\xE9ro enregistr\xE9." : void 0, embeds: [ficheEmbed(r, true)] }) : fail(i, r);
  },
  async vente(i) {
    const r = await site({ action: "cmd_vente", as: i.user.id, bien: i.options.getString("bateau"), client: i.options.getString("client"), statut: i.options.getString("statut") });
    return r.ok ? i.editReply(`\u2705 Vente enregistr\xE9e : **${r.boat}** (${r.statut}) \xB7 argent ajout\xE9 \xE0 l'entreprise **${money(r.marge)}**. Elle appara\xEEt dans ton casier.`) : fail(i, r);
  },
  async facture(i) {
    const r = await site({ action: "cmd_facture", as: i.user.id, client: i.options.getString("client"), cle: i.options.getInteger("cle"), carte: i.options.getInteger("carte"), oxy: i.options.getInteger("oxygene") });
    return r.ok ? i.editReply(`\u2705 Facture enregistr\xE9e : ${r.cle} cl\xE9(s), ${r.carte} carte(s) grise(s), ${r.oxy} bouteille(s) \xB7 total **${money(r.total)}**.`) : fail(i, r);
  },
  async location(i) {
    const debut = i.options.getString("debut") ? parseDate(i.options.getString("debut")) : "", fin = i.options.getString("fin") ? parseDate(i.options.getString("fin")) : "";
    if (debut === null || fin === null) return i.editReply("\u26A0\uFE0F Date invalide : \xE9cris-la comme 25/12/2026, 25/12 ou \xAB demain \xBB.");
    const r = await site({ action: "cmd_location", as: i.user.id, bien: i.options.getString("bateau"), locataire: i.options.getString("locataire"), debut, fin, statut: i.options.getString("statut") });
    return r.ok ? i.editReply(`\u2705 Location enregistr\xE9e : **${r.boat}** du ${frDate(r.debut)} au ${frDate(r.fin)} \xB7 **${money(r.loyer)}** \xE0 facturer.`) : fail(i, r);
  },
  async absence(i) {
    const du = parseDate(i.options.getString("du")), au = parseDate(i.options.getString("au"));
    if (!du || !au) return i.editReply("\u26A0\uFE0F Date invalide : \xE9cris-la comme 25/12/2026, 25/12 ou \xAB demain \xBB.");
    const r = await site({ action: "cmd_absence", as: i.user.id, type: i.options.getString("type"), du, au });
    return r.ok ? i.editReply(`\u2705 Absence d\xE9clar\xE9e (${r.type}) du ${frDate(r.du)} au ${frDate(r.au)}. Elle est en attente de validation.`) : fail(i, r);
  },
  async note(i) {
    const r = await site({ action: "cmd_note", as: i.user.id, motif: i.options.getString("motif"), montant: i.options.getNumber("montant") });
    return r.ok ? i.editReply(`\u2705 Note de frais envoy\xE9e : ${r.motif} \xB7 **${money(r.montant)}** (en attente de validation).`) : fail(i, r);
  },
  async prestations(i) {
    await refreshCatalogue();
    const p = catalogue.prices;
    const e = new EmbedBuilder().setColor(BLUE).setTitle("\u{1F9FE} Prestations disponibles").setDescription([
      `\u{1F511} **Double de cl\xE9** \xB7 ${money(p.cle)}`,
      `\u{1FAAA} **Carte grise** (changement) \xB7 ${money(p.carte)}`,
      `\u{1FAE7} **Bouteille d'oxyg\xE8ne** \xB7 ${money(p.oxy)} l'unit\xE9`
    ].join("\n")).setFooter({ text: "Facturer avec /facture" });
    return i.editReply({ embeds: [e] });
  },
  async aide(i) {
    const all = [...commands, ...commands6, ...MODS.flatMap((m) => m.commands)].map((c) => typeof c?.toJSON === "function" ? c.toJSON() : c).filter((c) => c && c.name);
    const seen = /* @__PURE__ */ new Set(), lines = [];
    for (const c of all.sort((x, y) => x.name.localeCompare(y.name))) {
      if (seen.has(c.name)) continue;
      seen.add(c.name);
      const subs = (c.options ?? []).filter((o) => o.type === 1 || o.type === 2);
      if (!subs.length) lines.push(`**/${c.name}** \u2014 ${c.description}`);
      else {
        lines.push(`**/${c.name}** \u2014 ${c.description}`);
        for (const o of subs) lines.push(`\u2003\u21B3 \`/${c.name} ${o.name}\` \u2014 ${o.description}`);
      }
    }
    const pages = [];
    let cur = "";
    for (const l of lines) {
      if (cur.length + l.length + 1 > 3800) { pages.push(cur); cur = ""; }
      cur += l + "\n";
    }
    if (cur) pages.push(cur);
    const embeds = pages.map((d, n) => {
      const e = new EmbedBuilder().setColor(BLUE).setDescription(d);
      if (n === 0) e.setTitle(`\u{1F4D8} Commandes du bot \xB7 ${seen.size}`);
      if (n === pages.length - 1) e.setFooter({ text: "Les commandes marqu\xE9es \xAB direction \xBB sont r\xE9serv\xE9es au staff." });
      return e;
    });
    await i.editReply({ embeds: embeds.slice(0, 10) });
  },
  async effectif(i) {
    const r = await site({ action: "cmd_effectif", as: i.user.id });
    if (!r.ok) return fail(i, r);
    const e = new EmbedBuilder().setColor(BLUE).setTitle(`\u{1F465} Effectif \xB7 ${r.total}`).setDescription(r.rows.map((x) => `\u2022 **${x.nom}** \xB7 ${x.poste || "\u2014"}${x.tel ? " \xB7 " + x.tel : ""}`).join("\n").slice(0, 4e3) || "Aucun employ\xE9 enregistr\xE9.");
    return i.editReply({ embeds: [e] });
  },
  async fiche(i) {
    const m = i.options.getUser("membre");
    const r = await site({ action: "cmd_fiche", as: i.user.id, target: m?.id });
    return r.ok ? i.editReply({ embeds: [ficheEmbed(r, !m || m.id === i.user.id)] }) : fail(i, r);
  },
  async grade(i) {
    const m = i.options.getUser("membre"), grade = i.options.getString("grade");
    const r = await site({ action: "cmd_grade", as: i.user.id, target: m.id, grade });
    if (!r.ok) return fail(i, r);
    let note = "";
    const member = await i.guild.members.fetch(m.id).catch(() => null), roles = i.guild.roles.cache;
    if (member) {
      const want = roles.find((x) => norm(x.name) === norm(grade));
      for (const g of GRADES) {
        const role = roles.find((x) => norm(x.name) === norm(g));
        if (role && role.id !== want?.id && member.roles.cache.has(role.id)) await member.roles.remove(role).catch(() => {
          note = " \u26A0\uFE0F Un ancien r\xF4le n\u2019a pas pu \xEAtre retir\xE9.";
        });
      }
      if (want) await member.roles.add(want).catch(() => {
        note += " \u26A0\uFE0F R\xF4le Discord non donn\xE9 (mon r\xF4le est trop bas).";
      });
      else note += ` \u26A0\uFE0F Aucun r\xF4le Discord nomm\xE9 \xAB ${grade} \xBB : la synchronisation automatique risque de remettre l'ancien grade.`;
    }
    return i.editReply(`\u2705 ${r.name} est maintenant **${r.grade}** sur le site.${note}`);
  },
  async catalogue(i) {
    const sub = i.options.getSubcommand();
    const body = { action: "cmd_catalogue", as: i.user.id, mode: sub === "voir" ? "view" : sub === "modifier" ? "boat" : "prices" };
    if (sub === "modifier") Object.assign(body, { nom: i.options.getString("bateau"), prix: i.options.getNumber("prix"), marge: i.options.getNumber("marge"), coffre: i.options.getNumber("coffre") });
    if (sub === "prix") Object.assign(body, { cle: i.options.getNumber("cle"), carte: i.options.getNumber("carte"), oxy: i.options.getNumber("oxygene") });
    const r = await site(body);
    if (!r.ok) return fail(i, r);
    await refreshCatalogue();
    const lines = r.boats.map((b) => `**${b.nom}** \xB7 ${money(b.prix)} \xB7 coffre ${b.coffre} kg${r.admin ? ` \xB7 marge ${money(b.marge)}` : ""}`);
    const e = new EmbedBuilder().setColor(BLUE).setTitle("\u{1F6A2} Catalogue").setDescription(lines.join("\n").slice(0, 4e3)).addFields({ name: "Prestations", value: `Double de cl\xE9 ${money(r.prices.cle)} \xB7 Carte grise ${money(r.prices.carte)} \xB7 Oxyg\xE8ne ${money(r.prices.oxy)}` });
    if (r.locs.length) e.addFields({ name: "En location", value: r.locs.map((l) => `${l.nom} \xB7 ${money(l.prix)}`).join("\n").slice(0, 1e3) });
    return i.editReply({ content: sub === "voir" ? void 0 : "\u2705 Catalogue mis \xE0 jour.", embeds: [e] });
  },
  async stats(i) {
    const m = i.options.getUser("membre");
    const r = await site({ action: "cmd_stats", as: i.user.id, target: m?.id });
    if (!r.ok) return fail(i, r);
    const line = (w) => `**${w.ventes}** vente(s) (${w.vendues} vendue(s)) \xB7 **${money(w.marge)}** ajout\xE9s
\u{1F9FE} ${w.factures} facture(s) \xB7 ${money(w.factures_total)}
\u2693 ${w.locations} location(s) \xB7 ${money(w.loyers)}`;
    const e = new EmbedBuilder().setColor(BLUE).setTitle(`\u{1F4C8} Stats \xB7 ${r.name}`).addFields(
      { name: `Cette semaine (${frDate(r.week.start)} \u2192 ${frDate(r.week.end)})`, value: line(r.week) + `
\u23F1\uFE0F ${fmtDur(r.hours)} de service` },
      { name: `Semaine derni\xE8re (${frDate(r.prev.start)} \u2192 ${frDate(r.prev.end)})`, value: line(r.prev) + `
\u23F1\uFE0F ${fmtDur(r.hours_prev)} de service` }
    );
    return i.editReply({ embeds: [e] });
  },
  async logs(i) {
    const r = await site({ action: "cmd_logs", as: i.user.id, n: i.options.getInteger("nombre") ?? 10 });
    if (!r.ok) return fail(i, r);
    const text = r.logs.map((l) => `\`${String(l.at).slice(5, 16)}\` **${l.actor}** \xB7 ${l.summary}`.slice(0, 220)).join("\n");
    return i.editReply({ embeds: [new EmbedBuilder().setColor(BLUE).setTitle("\u{1F5D2}\uFE0F Derniers \xE9v\xE8nements").setDescription(text.slice(0, 4e3) || "Aucun \xE9v\xE8nement.")] });
  },
  async annonce(i) {
    if (!isStaff(i)) return i.editReply(DENIED.content);
    const title = i.options.getString("titre"), body = i.options.getString("texte"), ping = i.options.getBoolean("ping") ?? false;
    const r = await site({ action: "annonce_add", title, body, by: i.user.displayName });
    if (!r.ok) return fail(i, r);
    const ch = await postAnnonce(i.guild, { title, body, by: i.user.displayName, ping }).catch(() => false);
    return i.editReply(ch ? `\u2705 Annonce publi\xE9e sur le site et dans <#${ch.id}>.` : "\u2705 Annonce publi\xE9e sur le site. \u26A0\uFE0F Aucun salon d'annonces r\xE9gl\xE9 : utilise /config salon annonces.");
  }
};
async function interaction(i) {
  if (i.isAutocomplete()) {
    const f = i.options.getFocused(true);
    if (f.name !== "bateau") return false;
    await i.respond(suggest(i.commandName === "location" ? catalogue.locs : catalogue.boats, f.value));
    return true;
  }
  if (!i.isChatInputCommand() || !handlers[i.commandName]) return false;
  await i.deferReply({ flags: EPH });
  await handlers[i.commandName](i);
  return true;
}
function start() {
  const safe = (fn) => async () => {
    try {
      await fn();
    } catch (err) {
      console.error("T\xE2che de fond :", err.message);
    }
  };
  const sweep = safe(async () => {
    const r = await site({ action: "service_sweep" });
    if (r.ok) for (const c of r.closed) await postService(guild(), c.discord_id, false, c.ms, true);
  });
  const reminders = safe(async () => {
    const r = await site({ action: "convoc_due" });
    if (!r.ok) return;
    for (const d of r.due) {
      const e = new EmbedBuilder().setColor(11740702).setTitle("\u23F0 Rappel : convocation dans moins d\u20191 heure").setDescription(`${d.convoc || "Convocation"}

**Ta pr\xE9sence est obligatoire.** Une absence entra\xEEne un licenciement.`).setTimestamp();
      if (!await dm(d.discord_id, { embeds: [e] })) {
        const ch = await chan(guild(), "sanctions");
        await ch?.send({ content: `\u23F0 <@${d.discord_id}> : convocation dans moins d'1 h (${d.convoc}). Tes messages priv\xE9s sont ferm\xE9s.`, allowedMentions: { users: [d.discord_id] } }).catch(() => {
        });
      }
    }
  });
  setInterval(sweep, 5 * 6e4);
  setInterval(reminders, 6e4);
  setInterval(safe(refreshCatalogue), 5 * 6e4);
  sweep();
  reminders();
}

// m-mod.js
var m_mod_exports = {};
__export(m_mod_exports, {
  banBlacklisted: () => banBlacklisted,
  commands: () => commands3,
  interaction: () => interaction3,
  setup: () => setup
});
import { SlashCommandBuilder as SlashCommandBuilder3, EmbedBuilder as EmbedBuilder3, ChannelType as ChannelType2, PermissionFlagsBits as P3 } from "discord.js";

// m-reports.js
var m_reports_exports = {};
__export(m_reports_exports, {
  commands: () => commands2,
  interaction: () => interaction2,
  lockReports: () => lockReports
});
import {
  SlashCommandBuilder as SlashCommandBuilder2,
  EmbedBuilder as EmbedBuilder2,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  PermissionFlagsBits as P2
} from "discord.js";
var label = (n) => "R-" + String(n).padStart(3, "0");
var STATUS = { take: ["Pris en charge", 3108830], done: ["R\xE9solu", 1276491], close: ["Class\xE9", 5992064] };
var commands2 = [
  new SlashCommandBuilder2().setName("rapport").setDescription("Signale un probl\xE8me ou un conflit \xE0 la direction").addStringOption((o) => o.setName("sujet").setDescription("R\xE9sum\xE9 en quelques mots").setRequired(true).setMaxLength(100)).addStringOption((o) => o.setName("description").setDescription("Explique ce qui s\u2019est pass\xE9").setRequired(true).setMaxLength(1500)).addStringOption((o) => o.setName("concernes").setDescription("Personnes concern\xE9es (facultatif)").setMaxLength(200)).addBooleanOption((o) => o.setName("anonyme").setDescription("Ton nom ne sera pas affich\xE9 dans le rapport")).addAttachmentOption((o) => o.setName("piece_jointe").setDescription("Capture d\u2019\xE9cran ou fichier (facultatif)"))
];
var buttons = (n, closed = false) => new ActionRowBuilder().addComponents(
  ...closed ? [] : [
    new ButtonBuilder().setCustomId(`rpt:take:${n}`).setLabel("Pris en charge").setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId(`rpt:done:${n}`).setLabel("R\xE9solu").setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`rpt:close:${n}`).setLabel("Class\xE9").setStyle(ButtonStyle.Secondary)
  ],
  new ButtonBuilder().setCustomId(`rpt:thread:${n}`).setLabel("Fil priv\xE9").setStyle(ButtonStyle.Secondary)
);
async function lockReports(g) {
  const ch = await chan(g, "rapports");
  if (!ch?.permissionOverwrites) return false;
  const ow = (id) => ch.permissionOverwrites.cache.get(id);
  try {
    if (!ow(g.id)?.deny.has(P2.ViewChannel)) await ch.permissionOverwrites.edit(g.id, { ViewChannel: false });
    if (STAFF_ROLE && !ow(STAFF_ROLE)?.allow.has(P2.ViewChannel)) await ch.permissionOverwrites.edit(STAFF_ROLE, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true, CreatePrivateThreads: true, SendMessagesInThreads: true });
    if (!ow(state.client.user.id)?.allow.has(P2.ViewChannel)) await ch.permissionOverwrites.edit(state.client.user.id, { ViewChannel: true, SendMessages: true, EmbedLinks: true, ReadMessageHistory: true, CreatePrivateThreads: true, SendMessagesInThreads: true, ManageThreads: true });
    return true;
  } catch (err) {
    console.error("Verrouillage du salon des rapports :", err.message);
    return false;
  }
}
async function rapport(i) {
  const ch = await chan(i.guild, "rapports");
  if (!ch) return i.editReply("\u26A0\uFE0F Le salon des rapports est introuvable. Demande \xE0 la direction de le r\xE9gler avec /config salon rapports.");
  const att = i.options.getAttachment("piece_jointe"), anonyme = i.options.getBoolean("anonyme") ?? false;
  const subject = i.options.getString("sujet"), description = i.options.getString("description"), concerned = i.options.getString("concernes") ?? "";
  const res = await site({ action: "report_add", discord_id: i.user.id, name: i.user.displayName, subject, description, concerned, anonymous: anonyme, attachment: att?.url ?? "" });
  if (!res.ok) return i.editReply(`\u26A0\uFE0F ${siteErr(res)}.`);
  const e = new EmbedBuilder2().setColor(15114496).setTitle(`\u{1F4DD} Rapport #${res.label} \xB7 ${subject}`).setDescription(description).setTimestamp().addFields({ name: "Auteur", value: anonyme ? "*Anonyme*" : `<@${i.user.id}>`, inline: true }, { name: "Statut", value: "Nouveau", inline: true });
  if (concerned) e.addFields({ name: "Personnes concern\xE9es", value: concerned });
  if (att) {
    if (att.contentType?.startsWith("image/")) e.setImage(att.url);
    else e.addFields({ name: "Pi\xE8ce jointe", value: `[${att.name}](${att.url})` });
  }
  e.setFooter({ text: "Statut : Nouveau" });
  const msg = await ch.send({ content: `<@&${STAFF_ROLE}> nouveau rapport`, embeds: [e], components: [buttons(res.num)], allowedMentions: { roles: [STAFF_ROLE] } });
  await site({ action: "report_msg", num: res.num, message_id: msg.id, channel_id: ch.id });
  return i.editReply(`\u2705 Ton rapport **#${res.label}** a \xE9t\xE9 transmis \xE0 la direction${anonyme ? " de fa\xE7on anonyme" : ""}. Tu seras pr\xE9venu(e) en message priv\xE9 quand il avance.`);
}
async function onButton(i) {
  if (!isStaff(i)) return i.reply(DENIED);
  const [, action, numStr] = i.customId.split(":"), num = Number(numStr);
  if (action === "thread") {
    const name = `rapport-${label(num).toLowerCase()}`;
    const existing = i.channel.threads?.cache.find((t) => t.name === name && !t.archived);
    if (existing) return i.reply({ content: `\u2139\uFE0F Le fil existe d\xE9j\xE0 : <#${existing.id}>`, flags: EPH });
    try {
      const t = await i.channel.threads.create({ name, type: ChannelType.PrivateThread, invitable: false, reason: `Fil priv\xE9 du rapport ${label(num)}` });
      await t.members.add(i.user.id);
      await t.send(`\u{1F512} Fil priv\xE9 du rapport **#${label(num)}**. Ajoute ici (avec une mention) les personnes de la direction qui doivent en discuter.`);
      return i.reply({ content: `\u2705 Fil priv\xE9 cr\xE9\xE9 : <#${t.id}>`, flags: EPH });
    } catch (err) {
      return i.reply({ content: `\u26A0\uFE0F Impossible de cr\xE9er le fil (permission \xAB Cr\xE9er des fils priv\xE9s \xBB manquante ?) : ${err.message}`, flags: EPH });
    }
  }
  const [status, color] = STATUS[action] ?? [];
  if (!status) return false;
  await i.deferUpdate();
  const res = await site({ action: "report_status", num, status, by: i.user.displayName });
  if (!res.ok) return i.followUp({ content: `\u26A0\uFE0F ${siteErr(res)}.`, flags: EPH });
  const embed = EmbedBuilder2.from(i.message.embeds[0]).setColor(color).setFooter({ text: `Statut : ${status} \xB7 par ${i.user.displayName}` });
  const fields = (embed.data.fields ?? []).map((f) => f.name === "Statut" ? { ...f, value: status } : f);
  embed.setFields(fields);
  await i.editReply({ embeds: [embed], components: [buttons(num, status === "Class\xE9")] });
  await dm(res.author_did, { embeds: [new EmbedBuilder2().setColor(color).setTitle(`\u{1F4DD} Ton rapport #${res.label} avance`).setDescription(`**${res.subject}**
Nouveau statut : **${status}**`).setTimestamp()] });
  return true;
}
async function interaction2(i) {
  if (i.isChatInputCommand() && i.commandName === "rapport") {
    await i.deferReply({ flags: EPH });
    await rapport(i);
    return true;
  }
  if (i.isButton() && i.customId.startsWith("rpt:")) {
    await onButton(i);
    return true;
  }
  return false;
}

// m-mod.js
var RED = 11740702;
var ORANGE = 14242846;
var AMBER = 15114496;
var GREEN = 1276491;
var GREY = 5992064;
var reasonOpt = (o, req = true) => o.setName("motif").setDescription("Motif").setRequired(req).setMaxLength(400);
var userOpt = (o, desc = "La personne") => o.setName("membre").setDescription(desc).setRequired(true);
var CHANNEL_KEYS = [
  ["logs", "Logs du bot"],
  ["statut", "Statut du bot (en ligne / hors ligne)"],
  ["monitoring", "Rapport horaire du bot"],
  ["sanctions", "Sanctions"],
  ["rc", "Recrutements (RC)"],
  ["avis", "Avis"],
  ["bienvenue", "Bienvenue"],
  ["rapports", "Rapports"],
  ["radio", "Radio (salon vocal)"],
  ["service", "Prise de service"],
  ["annonces", "Annonces"]
];
var commands3 = [
  new SlashCommandBuilder3().setName("ban").setDescription("Bannit un membre").addUserOption((o) => userOpt(o)).addStringOption((o) => reasonOpt(o)).addIntegerOption((o) => o.setName("jours").setDescription("Supprimer ses messages des X derniers jours (0 \xE0 7)").setMinValue(0).setMaxValue(7)),
  new SlashCommandBuilder3().setName("kick").setDescription("Expulse un membre").addUserOption((o) => userOpt(o)).addStringOption((o) => reasonOpt(o)),
  new SlashCommandBuilder3().setName("timeout").setDescription("R\xE9duit un membre au silence (ou l\xE8ve la sanction)").addUserOption((o) => userOpt(o)).addIntegerOption((o) => o.setName("duree").setDescription("Dur\xE9e").setRequired(true).addChoices(
    { name: "Lever le timeout", value: 0 },
    { name: "10 minutes", value: 10 },
    { name: "1 heure", value: 60 },
    { name: "6 heures", value: 360 },
    { name: "1 jour", value: 1440 },
    { name: "7 jours", value: 10080 }
  )).addStringOption((o) => reasonOpt(o, false)),
  new SlashCommandBuilder3().setName("unban").setDescription("L\xE8ve un bannissement").addStringOption((o) => o.setName("id").setDescription("ID Discord de la personne").setRequired(true).setMaxLength(25)).addStringOption((o) => reasonOpt(o, false)),
  new SlashCommandBuilder3().setName("purge").setDescription("Supprime des messages du salon").addIntegerOption((o) => o.setName("nombre").setDescription("Combien (1 \xE0 100)").setRequired(true).setMinValue(1).setMaxValue(100)).addUserOption((o) => o.setName("membre").setDescription("Seulement les messages de cette personne")),
  new SlashCommandBuilder3().setName("warn").setDescription("Avertit un membre (inscrit \xE0 son historique)").addUserOption((o) => userOpt(o)).addStringOption((o) => reasonOpt(o)),
  new SlashCommandBuilder3().setName("historique").setDescription("Historique de mod\xE9ration d'un membre").addUserOption((o) => userOpt(o)),
  new SlashCommandBuilder3().setName("bl").setDescription("Blacklist partag\xE9e avec le site (bannie automatiquement \xE0 l\u2019arriv\xE9e)").addSubcommand((s) => s.setName("ajouter").setDescription("Blacklister quelqu\u2019un (ban + liste du site)").addUserOption((o) => userOpt(o)).addStringOption((o) => reasonOpt(o))).addSubcommand((s) => s.setName("retirer").setDescription("Retirer de la blacklist (et d\xE9bannir)").addStringOption((o) => o.setName("id").setDescription("ID Discord").setRequired(true).setMaxLength(25))).addSubcommand((s) => s.setName("liste").setDescription("Voir la blacklist")),
  new SlashCommandBuilder3().setName("config").setDescription("R\xE8gle les salons et r\xF4les du bot").addSubcommand((s) => s.setName("salon").setDescription("Choisir un salon pour une fonction").addStringOption((o) => o.setName("fonction").setDescription("Fonction").setRequired(true).addChoices(...CHANNEL_KEYS.map(([value, name]) => ({ name, value })))).addChannelOption((o) => o.setName("salon").setDescription("Le salon").setRequired(true).addChannelTypes(ChannelType2.GuildText, ChannelType2.GuildAnnouncement, ChannelType2.GuildVoice, ChannelType2.GuildStageVoice))).addSubcommand((s) => s.setName("client").setDescription("R\xF4le donn\xE9 aux personnes qui rejoignent la radio").addRoleOption((o) => o.setName("role").setDescription("Le r\xF4le Client").setRequired(true))).addSubcommand((s) => s.setName("voir").setDescription("Voir les r\xE9glages actuels"))
];
var caseEmbed = (type, color, target, mod, reason, extra) => {
  const e = new EmbedBuilder3().setColor(color).setTitle(type).setTimestamp().addFields(
    { name: "Personne", value: `${target.tag ?? target.username ?? target.id} (<@${target.id}>)
\`${target.id}\``, inline: true },
    { name: "Par", value: `<@${mod.id}>`, inline: true },
    { name: "Motif", value: reason || "Sans motif" }
  );
  if (extra) e.addFields({ name: "D\xE9tails", value: extra });
  return e;
};
async function record(i, type, target, reason) {
  const r = await site({ action: "mod_case", type, target_id: target.id, target_name: target.displayName ?? target.username ?? target.id, mod_id: i.user.id, mod_name: i.user.displayName, reason });
  return r.ok ? r.n : null;
}
var protectedTarget = (i, user) => user.id === i.user.id ? "Tu ne peux pas te sanctionner toi-m\xEAme." : user.bot ? "Je ne sanctionne pas les bots." : user.id === i.guild.ownerId ? "Impossible : propri\xE9taire du serveur." : null;
var hierarchy = (i, m, flag) => m && !m[flag] ? "\u26D4 Je ne peux pas le faire : cette personne a un r\xF4le sup\xE9rieur ou \xE9gal au mien (ou je n'ai pas la permission)." : null;
var handlers2 = {
  async ban(i) {
    const user = i.options.getUser("membre"), reason = i.options.getString("motif"), jours = i.options.getInteger("jours") ?? 0;
    const bad = protectedTarget(i, user);
    if (bad) return i.editReply("\u26A0\uFE0F " + bad);
    const m = await i.guild.members.fetch(user.id).catch(() => null), h = hierarchy(i, m, "bannable");
    if (h) return i.editReply(h);
    await dm(user.id, { embeds: [new EmbedBuilder3().setColor(RED).setTitle(`Tu as \xE9t\xE9 banni de ${i.guild.name}`).setDescription(`Motif : ${reason}`)] });
    await i.guild.members.ban(user.id, { reason: `${reason} (par ${i.user.tag})`, deleteMessageSeconds: jours * 86400 });
    const n = await record(i, "ban", user, reason);
    await logToChannel(caseEmbed("\u{1F528} Bannissement", RED, user, i.user, reason, jours ? `Messages supprim\xE9s : ${jours} jour(s)` : null));
    return i.editReply(`\u2705 ${user.tag} est banni.${n ? ` (cas #${n})` : ""}`);
  },
  async kick(i) {
    const user = i.options.getUser("membre"), reason = i.options.getString("motif");
    const bad = protectedTarget(i, user);
    if (bad) return i.editReply("\u26A0\uFE0F " + bad);
    const m = await i.guild.members.fetch(user.id).catch(() => null);
    if (!m) return i.editReply("\u26A0\uFE0F Cette personne n'est pas sur le serveur.");
    const h = hierarchy(i, m, "kickable");
    if (h) return i.editReply(h);
    await dm(user.id, { embeds: [new EmbedBuilder3().setColor(ORANGE).setTitle(`Tu as \xE9t\xE9 expuls\xE9 de ${i.guild.name}`).setDescription(`Motif : ${reason}`)] });
    await m.kick(`${reason} (par ${i.user.tag})`);
    const n = await record(i, "kick", user, reason);
    await logToChannel(caseEmbed("\u{1F462} Expulsion", ORANGE, user, i.user, reason));
    return i.editReply(`\u2705 ${user.tag} est expuls\xE9.${n ? ` (cas #${n})` : ""}`);
  },
  async timeout(i) {
    const user = i.options.getUser("membre"), min = i.options.getInteger("duree"), reason = i.options.getString("motif") ?? "";
    const bad = protectedTarget(i, user);
    if (bad) return i.editReply("\u26A0\uFE0F " + bad);
    const m = await i.guild.members.fetch(user.id).catch(() => null);
    if (!m) return i.editReply("\u26A0\uFE0F Cette personne n'est pas sur le serveur.");
    const h = hierarchy(i, m, "moderatable");
    if (h) return i.editReply(h);
    await m.timeout(min ? min * 6e4 : null, `${reason || "Timeout"} (par ${i.user.tag})`);
    if (min) await dm(user.id, { embeds: [new EmbedBuilder3().setColor(AMBER).setTitle(`Tu as \xE9t\xE9 r\xE9duit au silence sur ${i.guild.name}`).setDescription(`Dur\xE9e : ${min} min \xB7 Motif : ${reason || "non pr\xE9cis\xE9"}`)] });
    const n = await record(i, min ? "timeout" : "untimeout", user, reason);
    await logToChannel(caseEmbed(min ? "\u{1F507} Timeout" : "\u{1F50A} Timeout lev\xE9", min ? AMBER : GREEN, user, i.user, reason, min ? `Dur\xE9e : ${min} min` : null));
    return i.editReply(min ? `\u2705 ${user.tag} est r\xE9duit au silence ${min} min.${n ? ` (cas #${n})` : ""}` : `\u2705 Timeout de ${user.tag} lev\xE9.`);
  },
  async unban(i) {
    const id = i.options.getString("id").trim(), reason = i.options.getString("motif") ?? "";
    if (!/^\d{5,25}$/.test(id)) return i.editReply("\u26A0\uFE0F L'ID doit \xEAtre un nombre.");
    await i.guild.members.unban(id, `${reason || "D\xE9bannissement"} (par ${i.user.tag})`).catch(() => {
      throw new Error("cette personne n'est pas bannie");
    });
    const n = await record(i, "unban", { id, username: id }, reason);
    await logToChannel(caseEmbed("\u2705 D\xE9bannissement", GREEN, { id, username: id }, i.user, reason));
    return i.editReply(`\u2705 ${id} est d\xE9banni.${n ? ` (cas #${n})` : ""} S'il est dans la blacklist, retire-le aussi avec /bl retirer.`);
  },
  async purge(i) {
    const n = i.options.getInteger("nombre"), user = i.options.getUser("membre");
    let msgs = await i.channel.messages.fetch({ limit: 100 });
    if (user) msgs = msgs.filter((m) => m.author.id === user.id);
    const del = await i.channel.bulkDelete([...msgs.values()].slice(0, n), true);
    await logToChannel(new EmbedBuilder3().setColor(GREY).setTitle("\u{1F9F9} Purge").setTimestamp().setDescription(`${del.size} message(s) supprim\xE9(s) dans <#${i.channelId}> par <@${i.user.id}>${user ? ` (messages de <@${user.id}>)` : ""}.`));
    return i.editReply(`\u2705 ${del.size} message(s) supprim\xE9(s). (Discord ne permet pas de supprimer ceux de plus de 14 jours.)`);
  },
  async warn(i) {
    const user = i.options.getUser("membre"), reason = i.options.getString("motif");
    const bad = protectedTarget(i, user);
    if (bad) return i.editReply("\u26A0\uFE0F " + bad);
    const before = await site({ action: "mod_history", target_id: user.id });
    const count = (before.cases ?? []).filter((c) => c.type === "warn").length + 1;
    const n = await record(i, "warn", user, reason);
    const sent = await dm(user.id, { embeds: [new EmbedBuilder3().setColor(AMBER).setTitle(`\u26A0\uFE0F Avertissement sur ${i.guild.name}`).setDescription(`Motif : ${reason}
C'est ton avertissement n\xB0${count}.`)] });
    await logToChannel(caseEmbed(`\u26A0\uFE0F Avertissement n\xB0${count}`, AMBER, user, i.user, reason));
    return i.editReply(`\u2705 ${user.tag} est averti (n\xB0${count}${n ? `, cas #${n}` : ""}).${sent ? "" : " Ses MP sont ferm\xE9s : il n\u2019a pas re\xE7u le message."}`);
  },
  async historique(i) {
    const user = i.options.getUser("membre");
    const r = await site({ action: "mod_history", target_id: user.id });
    if (!r.ok) return i.editReply(`\u26A0\uFE0F ${siteErr(r)}.`);
    const lines = r.cases.map((c) => `**#${c.n}** \xB7 ${c.type} \xB7 ${frDate(c.at)} \xB7 ${c.reason || "sans motif"} \xB7 par ${c.mod_name}`.slice(0, 300));
    return i.editReply({ embeds: [new EmbedBuilder3().setColor(AMBER).setTitle(`\u{1F4CB} Historique \xB7 ${user.tag}`).setDescription(lines.join("\n").slice(0, 4e3) || "Aucune action de mod\xE9ration.")] });
  },
  async bl(i) {
    const sub = i.options.getSubcommand();
    if (sub === "liste") {
      const r2 = await site({ action: "bl_list" });
      if (!r2.ok) return i.editReply(`\u26A0\uFE0F ${siteErr(r2)}.`);
      const lines = r2.list.map((x) => `\u2022 **${x.name || x.discord_id}** (\`${x.discord_id}\`) \xB7 ${x.reason} \xB7 par ${x.by}`.slice(0, 300));
      return i.editReply({ embeds: [new EmbedBuilder3().setColor(RED).setTitle(`\u{1F6AB} Blacklist \xB7 ${r2.total}`).setDescription(lines.join("\n").slice(0, 4e3) || "Blacklist vide.")] });
    }
    if (sub === "ajouter") {
      const user = i.options.getUser("membre"), reason = i.options.getString("motif");
      const bad = protectedTarget(i, user);
      if (bad) return i.editReply("\u26A0\uFE0F " + bad);
      const r2 = await site({ action: "bl_add", discord_id: user.id, name: user.displayName ?? user.username, reason, by: i.user.displayName });
      if (!r2.ok) return i.editReply(`\u26A0\uFE0F ${siteErr(r2)}.`);
      const m = await i.guild.members.fetch(user.id).catch(() => null), h = hierarchy(i, m, "bannable");
      let banned = false;
      if (!h) banned = await i.guild.members.ban(user.id, { reason: `Blacklist : ${reason} (par ${i.user.tag})` }).then(() => true).catch(() => false);
      const n = await record(i, "blacklist", user, reason);
      await logToChannel(caseEmbed("\u{1F6AB} Blacklist", RED, user, i.user, reason, banned ? "Banni du serveur." : "Pas banni (r\xF4le sup\xE9rieur ou permission manquante)."));
      return i.editReply(`\u2705 ${user.tag} est dans la blacklist du site${banned ? " et banni du serveur" : " (\u26A0\uFE0F ban impossible : " + (h ? "r\xF4le sup\xE9rieur" : "erreur") + ")"}.${n ? ` (cas #${n})` : ""}`);
    }
    const id = i.options.getString("id").trim();
    const r = await site({ action: "bl_remove", discord_id: id, by: i.user.displayName });
    if (!r.ok) return i.editReply(`\u26A0\uFE0F ${siteErr(r)}.`);
    const unbanned = await i.guild.members.unban(id, "Retrait de la blacklist").then(() => true).catch(() => false);
    await logToChannel(new EmbedBuilder3().setColor(GREEN).setTitle("\u2705 Retrait de la blacklist").setTimestamp().setDescription(`\`${id}\` retir\xE9 par <@${i.user.id}>${unbanned ? " et d\xE9banni." : "."}`));
    return i.editReply(`\u2705 ${id} retir\xE9 de la blacklist${unbanned ? " et d\xE9banni" : " (il n\u2019\xE9tait pas banni)"}.`);
  },
  async config(i) {
    const sub = i.options.getSubcommand();
    if (sub === "voir") {
      const lines = CHANNEL_KEYS.map(([k, name]) => `**${name}** : ${chanId(k) ? `<#${chanId(k)}>` : "*non r\xE9gl\xE9*"}`);
      lines.push(`**R\xF4le Client (radio)** : ${chanId("client_role") ? `<@&${chanId("client_role")}>` : "*r\xF4le nomm\xE9 \xAB Client \xBB*"}`);
      return i.editReply({ embeds: [new EmbedBuilder3().setColor(3108830).setTitle("\u2699\uFE0F R\xE9glages du bot").setDescription(lines.join("\n"))] });
    }
    const key = sub === "client" ? "client_role" : i.options.getString("fonction");
    const target = sub === "client" ? i.options.getRole("role") : i.options.getChannel("salon");
    if (!CONFIG_KEYS.includes(key)) return i.editReply("\u26A0\uFE0F R\xE9glage inconnu.");
    if (key === "radio" && ![ChannelType2.GuildVoice, ChannelType2.GuildStageVoice].includes(target.type)) return i.editReply("\u26A0\uFE0F La radio doit \xEAtre un salon vocal.");
    if (key !== "radio" && sub !== "client" && [ChannelType2.GuildVoice, ChannelType2.GuildStageVoice].includes(target.type)) return i.editReply("\u26A0\uFE0F Choisis un salon textuel pour cette fonction.");
    const r = await site({ action: "bot_config_set", key, value: target.id, by: i.user.displayName });
    if (!r.ok) return i.editReply(`\u26A0\uFE0F ${siteErr(r)}.`);
    cfg[key] = target.id;
    if (key === "rapports") await lockReports(i.guild);
    return i.editReply(`\u2705 ${sub === "client" ? "R\xF4le Client" : CHANNEL_KEYS.find(([k]) => k === key)[1]} : ${sub === "client" ? `<@&${target.id}>` : `<#${target.id}>`}.` + (key === "rapports" ? " Le salon est r\xE9serv\xE9 \xE0 la direction (personne d\u2019autre ne voit les rapports)." : ""));
  }
};
async function interaction3(i) {
  if (!i.isChatInputCommand() || !handlers2[i.commandName]) return false;
  if (!isStaff(i)) {
    await i.reply(DENIED);
    return true;
  }
  await i.deferReply({ flags: EPH });
  try {
    await handlers2[i.commandName](i);
  } catch (err) {
    console.error(err);
    await i.editReply(`\u26A0\uFE0F Erreur : ${err.message}`).catch(() => {
    });
  }
  return true;
}
async function banBlacklisted(g, id, reason) {
  try {
    await g.members.ban(id, { reason: `Blacklist : ${reason}` });
    return true;
  } catch {
    return false;
  }
}
function setup(client2) {
  const mine = (g) => g?.id === GUILD_ID;
  const NOC = "*contenu non disponible (message ancien" + (MESSAGE_CONTENT ? ")*" : " ou option MESSAGE_CONTENT d\xE9sactiv\xE9e)*");
  client2.on("messageDelete", async (m) => {
    if (!mine(m.guild) || m.author?.bot || m.channelId === chanId("logs")) return;
    await logToChannel(new EmbedBuilder3().setColor(GREY).setTitle("\u{1F5D1}\uFE0F Message supprim\xE9").setTimestamp().setDescription(`Salon : <#${m.channelId}>
Auteur : ${m.author ? `<@${m.author.id}> (${m.author.tag})` : "*inconnu*"}

${(m.content || NOC).slice(0, 1500)}` + (m.attachments?.size ? `
\u{1F4CE} ${m.attachments.size} pi\xE8ce(s) jointe(s)` : "")));
  });
  client2.on("messageUpdate", async (o, n) => {
    if (!mine(n.guild) || n.author?.bot || !MESSAGE_CONTENT || o.content === n.content || !o.content || n.channelId === chanId("logs")) return;
    await logToChannel(new EmbedBuilder3().setColor(AMBER).setTitle("\u270F\uFE0F Message modifi\xE9").setTimestamp().setDescription(`Salon : <#${n.channelId}> \xB7 [Aller au message](${n.url})
Auteur : <@${n.author.id}>`).addFields({ name: "Avant", value: o.content.slice(0, 1e3) }, { name: "Apr\xE8s", value: (n.content || "\u2014").slice(0, 1e3) }));
  });
  client2.on("guildMemberAdd", async (m) => {
    if (!mine(m.guild)) return;
    const bl = await site({ action: "bl_check", discord_id: m.id });
    if (bl.ok && bl.listed) {
      const done = await banBlacklisted(m.guild, m.id, bl.reason);
      await logToChannel(new EmbedBuilder3().setColor(RED).setTitle("\u{1F6AB} Blacklist\xE9 \xE0 l\u2019arriv\xE9e").setTimestamp().setDescription(`<@${m.id}> (${m.user.tag}) est dans la blacklist : ${bl.reason || "sans motif"}
${done ? "Banni automatiquement." : "\u26A0\uFE0F Ban impossible (permission ou r\xF4le)."}`));
      return;
    }
    await logToChannel(new EmbedBuilder3().setColor(GREEN).setTitle("\u{1F4E5} Arriv\xE9e").setTimestamp().setDescription(`<@${m.id}> (${m.user.tag})
Compte cr\xE9\xE9 <t:${Math.floor(m.user.createdTimestamp / 1e3)}:R>`));
  });
  client2.on("guildMemberRemove", async (m) => {
    if (!mine(m.guild) || m.user.bot) return;
    const roles = m.roles?.cache?.filter((r) => r.id !== m.guild.id).map((r) => r.name).join(", ");
    await logToChannel(new EmbedBuilder3().setColor(ORANGE).setTitle("\u{1F4E4} D\xE9part").setTimestamp().setDescription(`<@${m.id}> (${m.user.tag})${m.joinedTimestamp ? `
Arriv\xE9 <t:${Math.floor(m.joinedTimestamp / 1e3)}:R>` : ""}${roles ? `
R\xF4les : ${roles.slice(0, 500)}` : ""}`));
  });
  client2.on("guildMemberUpdate", async (o, n) => {
    if (!mine(n.guild) || n.user.bot || o.partial) return;
    const added = n.roles.cache.filter((r) => !o.roles.cache.has(r.id)), removed = o.roles.cache.filter((r) => !n.roles.cache.has(r.id));
    if (!added.size && !removed.size) return;
    await logToChannel(new EmbedBuilder3().setColor(3108830).setTitle("\u{1F3AD} R\xF4les modifi\xE9s").setTimestamp().setDescription(`<@${n.id}> (${n.user.tag})`).addFields(
      ...added.size ? [{ name: "Ajout\xE9s", value: added.map((r) => r.name).join(", ").slice(0, 1e3) }] : [],
      ...removed.size ? [{ name: "Retir\xE9s", value: removed.map((r) => r.name).join(", ").slice(0, 1e3) }] : []
    ));
  });
}

// m-embed.js
var m_embed_exports = {};
__export(m_embed_exports, {
  commands: () => commands4,
  interaction: () => interaction4
});
import {
  SlashCommandBuilder as SlashCommandBuilder4,
  EmbedBuilder as EmbedBuilder4,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder as ActionRowBuilder2,
  ChannelType as ChannelType3
} from "discord.js";
var TEXT_TYPES = [ChannelType3.GuildText, ChannelType3.GuildAnnouncement];
var salonOpt = (o) => o.setName("salon").setDescription("Salon o\xF9 envoyer (le salon actuel par d\xE9faut)").addChannelTypes(...TEXT_TYPES);
var commands4 = [
  new SlashCommandBuilder4().setName("embed").setDescription("Cr\xE9e ou modifie un message int\xE9gr\xE9 (embed)").addSubcommand((s) => s.setName("creer").setDescription("Cr\xE9er un embed avec un formulaire").addChannelOption(salonOpt)).addSubcommand((s) => s.setName("modele").setDescription("Partir d\u2019un mod\xE8le enregistr\xE9").addStringOption((o) => o.setName("nom").setDescription("Nom du mod\xE8le").setRequired(true).setMaxLength(40)).addChannelOption(salonOpt)).addSubcommand((s) => s.setName("modeles").setDescription("Lister les mod\xE8les enregistr\xE9s")).addSubcommand((s) => s.setName("modifier").setDescription("Modifier un embed d\xE9j\xE0 envoy\xE9 par le bot").addStringOption((o) => o.setName("message").setDescription("ID du message (clic droit \u203A Copier l\u2019identifiant)").setRequired(true).setMaxLength(25)).addChannelOption(salonOpt)).addSubcommand((s) => s.setName("supprimer-modele").setDescription("Supprimer un mod\xE8le").addStringOption((o) => o.setName("nom").setDescription("Nom du mod\xE8le").setRequired(true).setMaxLength(40)))
];
var field = (id, label2, style, required, max, value, placeholder) => {
  const t = new TextInputBuilder().setCustomId(id).setLabel(label2).setStyle(style).setRequired(required).setMaxLength(max);
  if (value) t.setValue(String(value).slice(0, max));
  if (placeholder) t.setPlaceholder(placeholder);
  return new ActionRowBuilder2().addComponents(t);
};
var modal = (customId, title, v = {}) => new ModalBuilder().setCustomId(customId).setTitle(title).addComponents(
  field("titre", "Titre (facultatif)", TextInputStyle.Short, false, 256, v.title),
  field("texte", "Texte", TextInputStyle.Paragraph, true, 4e3, v.description),
  field("couleur", "Couleur (ex. #E6A100)", TextInputStyle.Short, false, 7, v.color, "#2F6FDE"),
  field("image", "Image (lien https://\u2026)", TextInputStyle.Short, false, 500, v.image),
  field("modele", "Enregistrer comme mod\xE8le (nom)", TextInputStyle.Short, false, 40)
);
async function command(i) {
  const sub = i.options.getSubcommand(), salon = i.options.getChannel("salon");
  if (sub === "creer") return i.showModal(modal(`embed:new:${salon?.id ?? i.channelId}`, "Nouvel embed"));
  if (sub === "modele") {
    const r = await site({ action: "tpl_get", name: i.options.getString("nom") });
    if (!r.ok) return i.reply({ content: r.error === "not_found" ? "\u26A0\uFE0F Mod\xE8le introuvable. Voir /embed modeles." : `\u26A0\uFE0F ${siteErr(r)}.`, flags: EPH });
    return i.showModal(modal(`embed:new:${salon?.id ?? i.channelId}`, "Embed depuis un mod\xE8le", r.tpl));
  }
  if (sub === "modifier") {
    const ch = salon ?? i.channel, msg = await ch.messages.fetch(i.options.getString("message").trim()).catch(() => null);
    if (!msg) return i.reply({ content: `\u26A0\uFE0F Message introuvable dans <#${ch.id}> (pr\xE9cise le salon avec l\u2019option \xAB salon \xBB).`, flags: EPH });
    if (msg.author.id !== i.client.user.id || !msg.embeds[0]) return i.reply({ content: "\u26A0\uFE0F Je ne peux modifier que mes propres embeds.", flags: EPH });
    const e = msg.embeds[0];
    return i.showModal(modal(`embed:edit:${ch.id}:${msg.id}`, "Modifier l\u2019embed", { title: e.title, description: e.description, color: e.hexColor, image: e.image?.url }));
  }
  await i.deferReply({ flags: EPH });
  if (sub === "modeles") {
    const r = await site({ action: "tpl_list" });
    return i.editReply(r.ok ? r.names.length ? `\u{1F4DA} Mod\xE8les : ${r.names.map((n) => `\`${n}\``).join(", ")}` : "Aucun mod\xE8le enregistr\xE9. Remplis le champ \xAB mod\xE8le \xBB du formulaire /embed creer pour en cr\xE9er." : `\u26A0\uFE0F ${siteErr(r)}.`);
  }
  if (sub === "supprimer-modele") {
    const r = await site({ action: "tpl_delete", name: i.options.getString("nom") });
    return i.editReply(r.ok ? "\u2705 Mod\xE8le supprim\xE9 (s\u2019il existait)." : `\u26A0\uFE0F ${siteErr(r)}.`);
  }
}
var buildEmbed = (f) => {
  const e = new EmbedBuilder4().setColor(hexColor(f.couleur)).setDescription(f.texte);
  if (f.titre) e.setTitle(f.titre);
  if (isUrl(f.image)) e.setImage(f.image.trim());
  return e;
};
var read = (i) => Object.fromEntries(["titre", "texte", "couleur", "image", "modele"].map((k) => [k, i.fields.getTextInputValue(k).trim()]));
async function submit(i) {
  const [, kind, chId, msgId] = i.customId.split(":");
  const f = read(i), e = buildEmbed(f);
  await i.deferReply({ flags: EPH });
  const ch = await i.guild.channels.fetch(chId).catch(() => null);
  if (!ch) return i.editReply("\u26A0\uFE0F Salon introuvable.");
  let sent;
  if (kind === "edit") {
    const msg = await ch.messages.fetch(msgId).catch(() => null);
    if (!msg) return i.editReply("\u26A0\uFE0F Message introuvable.");
    sent = await msg.edit({ embeds: [e] });
  } else sent = await ch.send({ embeds: [e], allowedMentions: { parse: [] } });
  let note = f.image && !isUrl(f.image) ? "\n\u26A0\uFE0F Image ignor\xE9e : le lien doit commencer par https://" : "";
  if (f.modele) {
    const r = await site({ action: "tpl_save", name: f.modele, title: f.titre, description: f.texte, color: f.couleur, image: isUrl(f.image) ? f.image : "" });
    note += r.ok ? `
\u{1F4BE} Mod\xE8le \xAB ${f.modele.toLowerCase()} \xBB enregistr\xE9.` : `
\u26A0\uFE0F Mod\xE8le non enregistr\xE9 : ${siteErr(r)}.`;
  }
  return i.editReply(`\u2705 Embed ${kind === "edit" ? "modifi\xE9" : "envoy\xE9"} : ${sent.url}${note}`);
}
async function interaction4(i) {
  if (i.isChatInputCommand() && i.commandName === "embed") {
    if (!isStaff(i)) {
      await i.reply(DENIED);
      return true;
    }
    try {
      await command(i);
    } catch (err) {
      console.error(err);
      const m = { content: `\u26A0\uFE0F Erreur : ${err.message}`, flags: EPH };
      await (i.deferred || i.replied ? i.followUp(m) : i.reply(m)).catch(() => {
      });
    }
    return true;
  }
  if (i.isModalSubmit() && i.customId.startsWith("embed:")) {
    if (!isStaff(i)) {
      await i.reply(DENIED);
      return true;
    }
    try {
      await submit(i);
    } catch (err) {
      console.error(err);
      await (i.deferred ? i.editReply(`\u26A0\uFE0F Erreur : ${err.message}`) : i.reply({ content: `\u26A0\uFE0F Erreur : ${err.message}`, flags: EPH })).catch(() => {
      });
    }
    return true;
  }
  return false;
}

// m-diag.js
var m_diag_exports = {};
__export(m_diag_exports, {
  commands: () => commands5,
  interaction: () => interaction5
});
import { SlashCommandBuilder as SlashCommandBuilder5, EmbedBuilder as EmbedBuilder5, PermissionFlagsBits as P4 } from "discord.js";
var commands5 = [new SlashCommandBuilder5().setName("diagnostic").setDescription("V\xE9rifie que le bot est bien configur\xE9 (direction)")];
var NEED = [
  ["BanMembers", "Bannir"],
  ["KickMembers", "Expulser"],
  ["ModerateMembers", "Exclure temporairement"],
  ["ManageMessages", "G\xE9rer les messages"],
  ["ManageChannels", "G\xE9rer les salons"],
  ["ManageRoles", "G\xE9rer les r\xF4les"],
  ["ManageWebhooks", "G\xE9rer les webhooks"],
  ["CreatePrivateThreads", "Cr\xE9er des fils priv\xE9s"],
  ["SendMessagesInThreads", "Envoyer des messages dans les fils"],
  ["MentionEveryone", "Mentionner @everyone"]
];
async function interaction5(i) {
  if (!i.isChatInputCommand() || i.commandName !== "diagnostic") return false;
  if (!isStaff(i)) {
    await i.reply(DENIED);
    return true;
  }
  await i.deferReply({ flags: EPH });
  const lines = [], t0 = Date.now(), r = await site({ action: "bot_config_get" });
  lines.push(r.ok ? `\u2705 Site joignable et cl\xE9 valide (${Date.now() - t0} ms)` : `\u274C Site : ${r.error}
   \u2192 v\xE9rifie SITE_URL dans Railway et que BOT_API_KEY est identique dans Netlify (puis red\xE9ploie le site)`);
  lines.push(catalogue.boats.length ? `\u2705 Catalogue charg\xE9 (${catalogue.boats.length} bateaux)` : "\u26A0\uFE0F Catalogue vide : l\u2019autocompl\xE9tion des bateaux ne marchera pas tant que le site n\u2019est pas joignable");
  const me = i.guild.members.me, miss = NEED.filter(([k]) => !me.permissions.has(P4[k])).map(([, n]) => n);
  lines.push(miss.length ? `\u274C Permissions manquantes au r\xF4le du bot : ${miss.join(", ")}` : "\u2705 Permissions du bot compl\xE8tes");
  const emp = i.guild.roles.cache.get(EMPLOYEE_ROLE);
  if (emp) lines.push(me.roles.highest.position > emp.position ? "\u2705 Le r\xF4le du bot est au-dessus du r\xF4le employ\xE9" : "\u274C Place le r\xF4le du bot AU-DESSUS du r\xF4le employ\xE9 (Param\xE8tres du serveur \u203A R\xF4les)");
  for (const [k, name] of [["service", "Prise de service"], ["logs", "Logs"], ["annonces", "Annonces"], ["rapports", "Rapports"], ["sanctions", "Sanctions"]]) {
    const c = await chan(i.guild, k);
    lines.push(c ? `\u2705 ${name} : <#${c.id}>` : `\u26A0\uFE0F ${name} : non r\xE9gl\xE9 \u2192 /config salon fonction:${k}`);
  }
  lines.push(MESSAGE_CONTENT ? "\u2705 Contenu des messages activ\xE9" : "\u2139\uFE0F Contenu des messages d\xE9sactiv\xE9 (facultatif : MESSAGE_CONTENT=1)");
  await i.editReply({ embeds: [new EmbedBuilder5().setColor(lines.some((l) => l.startsWith("\u274C")) ? 11740702 : 1276491).setTitle("\u{1FA7A} Diagnostic du bot").setDescription(lines.join("\n"))] });
  return true;
}

// index.js
var MODS = [m_site_exports, m_mod_exports, m_reports_exports, m_embed_exports, m_diag_exports];
var need = (k) => {
  const v = process.env[k];
  if (!v) {
    console.error(`Variable manquante : ${k}`);
    process.exit(1);
  }
  return v;
};
var TOKEN = need("DISCORD_TOKEN").trim().replace(/^["']|["']$/g, "").replace(/^Bot\s+/i, "");
var GUILD_ID2 = need("GUILD_ID");
var CATEGORY_ID = need("CATEGORY_ID");
var EMPLOYEE_ROLE2 = need("EMPLOYEE_ROLE_ID");
var STAFF_ROLE2 = need("STAFF_ROLE_ID");
var API_KEY2 = need("BOT_API_KEY");
var SITE_URL2 = need("SITE_URL").replace(/\/+$/, "");
var PORT = Number(process.env.PORT || 3e3);
var GRADES2 = ["Patron", "Co-patron", "Ressources Humaines", "Manager", "M\xE9canicien Naval", "Vendeur confirm\xE9", "Vendeur en test"];
var norm2 = (s) => String(s).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "");
var MC = process.env.MESSAGE_CONTENT === "1";
var client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildVoiceStates, GatewayIntentBits.GuildMessages, ...MC ? [GatewayIntentBits.MessageContent] : []],
  partials: [Partials.Message, Partials.Channel]
});
state.client = client;
setup(client);
var guild2 = () => client.guilds.cache.get(GUILD_ID2);
var EPH2 = 0;
async function site2(body) {
  try {
    const r = await fetch(SITE_URL2 + "/api-bot", {
      method: "POST",
      signal: AbortSignal.timeout(12e3),
      headers: { "Content-Type": "application/json", "x-api-key": API_KEY2 },
      body: JSON.stringify(body)
    });
    return await r.json().catch(() => ({ ok: false, error: "R\xE9ponse illisible (HTTP " + r.status + ")" }));
  } catch (err) {
    return { ok: false, error: "Site injoignable : " + err.message };
  }
}
var siteErr2 = (res) => ({
  not_found: "cette personne n'a pas encore de compte sur le site (elle ne s'est jamais connect\xE9e)",
  not_pending: `la fiche n'est pas en attente (statut : ${res.status || "?"})`,
  owner: "compte propri\xE9taire prot\xE9g\xE9"
})[res.error] ?? res.error;
async function alertStaff(msg) {
  console.error(msg);
  const ch = await chan(guild2(), "logs");
  ch?.send({ content: msg.slice(0, 1900), allowedMentions: { parse: [] } }).catch(() => {
  });
}
var topicOf = (id) => `casier:${id}`;
async function findCasier(g, id) {
  const all = await g.channels.fetch();
  return all.find((c) => c && c.parentId === CATEGORY_ID && c.topic === topicOf(id)) ?? null;
}
var slug = (s) => "casier-" + (String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "employe").slice(0, 80);
async function ensureWebhook(ch, force = false) {
  const hooks = await ch.fetchWebhooks();
  let hook = hooks.find((h) => h.owner?.id === client.user.id && h.name === "Docktease");
  if (hook && force) {
    await hook.delete("Recr\xE9ation du webhook");
    hook = null;
  }
  hook ??= await ch.createWebhook({ name: "Docktease" });
  const res = await site2({ action: "casier", discord_id: ch.topic.slice(7), webhook_url: hook.url });
  if (!res.ok) await alertStaff(`\u26A0\uFE0F Webhook cr\xE9\xE9 dans <#${ch.id}> mais le site ne l'a pas enregistr\xE9 : ${res.error}`);
  return hook;
}
var inflight = /* @__PURE__ */ new Map();
function ensureCasier(member) {
  if (!inflight.has(member.id)) inflight.set(member.id, createCasier(member).finally(() => inflight.delete(member.id)));
  return inflight.get(member.id);
}
async function createCasier(member) {
  const g = member.guild;
  let channel = await findCasier(g, member.id), created = false;
  if (!channel) {
    channel = await g.channels.create({
      name: slug(member.displayName),
      type: ChannelType4.GuildText,
      parent: CATEGORY_ID,
      topic: topicOf(member.id),
      reason: "Nouvel employ\xE9",
      permissionOverwrites: [
        { id: g.id, deny: [P5.ViewChannel] },
        { id: member.id, allow: [P5.ViewChannel, P5.ReadMessageHistory, P5.SendMessages, P5.AttachFiles] },
        { id: STAFF_ROLE2, allow: [P5.ViewChannel, P5.SendMessages, P5.ReadMessageHistory] },
        { id: client.user.id, allow: [P5.ViewChannel, P5.SendMessages, P5.ReadMessageHistory, P5.EmbedLinks, P5.ManageWebhooks, P5.ManageChannels] }
      ]
    });
    created = true;
  }
  if (!created) {
    const ow = channel.permissionOverwrites.cache.get(member.id);
    if (!ow || !ow.allow.has(P5.SendMessages) || ow.deny.has(P5.SendMessages)) {
      await channel.permissionOverwrites.edit(member.id, { ViewChannel: true, ReadMessageHistory: true, SendMessages: true, AddReactions: null, AttachFiles: true }).catch((err) => console.error("Droits casier :", err.message));
    }
  }
  await ensureWebhook(channel);
  if (created) {
    await channel.send({ content: `\u{1F44B} Bienvenue <@${member.id}> ! Voici ton casier : tes ventes et locations s'y afficheront.

\u27A1\uFE0F **Premi\xE8re \xE9tape** : connecte-toi sur le site avec Discord et remplis ta fiche :
${SITE_URL2}

D\xE8s que ta fiche sera envoy\xE9e, la direction pourra la valider ici.`, allowedMentions: { users: [member.id] } });
  }
  return { channel, created };
}
var frDate2 = (d) => /^(\d{4})-(\d{2})-(\d{2})$/.exec(d ?? "") ? d.split("-").reverse().join("/") : d || "\u2014";
var btn = (id, label2, style) => new ButtonBuilder2().setCustomId(id).setLabel(label2).setStyle(style);
var frDT = (d) => /^(\d{4})-(\d{2})-(\d{2})/.exec(d ?? "") ? d.slice(0, 10).split("-").reverse().join("/") : "";
var STATUS2 = { pending: ["En attente", 15114496], approved: ["Valid\xE9e", 1276491], refused: ["Refus\xE9e", 11740702], fired: ["Vir\xE9", 5992064] };
async function postFiche(member, p, status = "pending", extra = {}) {
  const { channel } = await ensureCasier(member);
  const pending = status === "pending";
  const [label2, color] = STATUS2[status] ?? ["Statut inconnu", 5992064];
  const embed = new EmbedBuilder6().setColor(color).setTitle(pending ? "\u{1F4CB} Nouvelle fiche \xE0 valider" : `\u{1F4CB} Fiche \xB7 ${label2}`).setDescription(`Fiche de <@${member.id}> sur le site.`).addFields(
    { name: "Nom", value: `${p.prenom ?? ""} ${p.nom ?? ""}`.trim() || "\u2014", inline: true },
    { name: "Naissance", value: frDate2(p.naissance), inline: true },
    { name: "Statut", value: label2, inline: true }
  );
  if (p.submitted_at) embed.addFields({ name: "Envoy\xE9e le", value: frDT(p.submitted_at) || "\u2014", inline: true });
  if (extra.refusal) embed.addFields({ name: "Motif du refus", value: String(extra.refusal).slice(0, 200) });
  embed.addFields({ name: "Pi\xE8ces (identit\xE9, permis)", value: `[Ouvrir la fiche sur le site](${SITE_URL2}/fiches)` });
  const msg = { embeds: [embed] };
  if (pending) {
    msg.content = `<@&${STAFF_ROLE2}>`;
    msg.allowedMentions = { roles: [STAFF_ROLE2] };
    msg.components = [new ActionRowBuilder3().addComponents(
      btn(`fiche:approve:${member.id}`, "Accepter", ButtonStyle2.Success),
      btn(`fiche:refuse:${member.id}`, "Refuser", ButtonStyle2.Secondary),
      btn(`fiche:fire:${member.id}`, "Virer", ButtonStyle2.Danger)
    )];
  }
  await channel.send(msg);
  return channel;
}
async function hasFiche(channel) {
  const msgs = await channel.messages.fetch({ limit: 50 });
  return msgs.some((m) => m.author.id === client.user.id && m.embeds.some((e) => e.title?.startsWith("\u{1F4CB}")));
}
var _membersAt = 0;
async function allMembers(g) {
  if (Date.now() - _membersAt > 10 * 6e4 || g.members.cache.size < 2) {
    try {
      await g.members.fetch();
      _membersAt = Date.now();
    } catch (err) {
      if (g.members.cache.size < 1) throw err;
      console.error("Liste des membres (cache utilis\xE9) :", err.message);
    }
  }
  return g.members.cache;
}
async function syncFiches(g) {
  const res = await site2({ action: "list" });
  if (!res.ok) return `\u26A0\uFE0F Site : ${siteErr2(res)}.`;
  const members = await allMembers(g);
  let posted = 0, already = 0, absent = 0, noRole = 0, failed = 0;
  for (const f of res.fiches) {
    const m = members.get(f.discord_id);
    if (!m) {
      absent++;
      continue;
    }
    if (!m.roles.cache.has(EMPLOYEE_ROLE2)) {
      noRole++;
      continue;
    }
    try {
      const { channel } = await ensureCasier(m);
      if (await hasFiche(channel)) {
        already++;
        continue;
      }
      await postFiche(m, f.profile, f.status, { refusal: f.refusal });
      posted++;
    } catch (err) {
      failed++;
      console.error(err);
    }
  }
  return `\u2705 **${posted}** fiche(s) envoy\xE9e(s) dans les casiers sur ${res.fiches.length}.
` + (already ? `\u2022 ${already} d\xE9j\xE0 pr\xE9sente(s) dans leur casier
` : "") + (noRole ? `\u2022 ${noRole} ignor\xE9e(s) : plus le r\xF4le employ\xE9
` : "") + (absent ? `\u2022 ${absent} ignor\xE9e(s) : plus sur le serveur
` : "") + (failed ? `\u2022 \u26A0\uFE0F ${failed} erreur(s), voir les logs du bot
` : "");
}
function gradeOf(member) {
  const names = member.roles.cache.filter((r) => r.id !== member.guild.id).map((r) => norm2(r.name));
  return GRADES2.find((g) => names.includes(norm2(g))) ?? (names.includes("vendeur") ? "Vendeur confirm\xE9" : null);
}
async function syncMemberGrade(member) {
  const grade = gradeOf(member);
  if (!grade) return null;
  const res = await site2({ action: "set_grade", discord_id: member.id, grade, by: "R\xF4le Discord" });
  return res.ok ? grade : null;
}
async function syncAllGrades(g) {
  const res = await site2({ action: "list" });
  if (!res.ok) return;
  const members = await allMembers(g);
  let n = 0;
  for (const f of res.fiches) {
    if (f.status !== "approved") continue;
    const m = members.get(f.discord_id), grade = m && gradeOf(m);
    if (!grade || grade === f.title) continue;
    const r = await site2({ action: "set_grade", discord_id: f.discord_id, grade, by: "R\xF4le Discord" });
    if (r.ok && r.changed) n++;
  }
  if (n) console.log(`Grades synchronis\xE9s avec le site : ${n}`);
}
async function doFire(g, did, by) {
  const res = await site2({ action: "fire", discord_id: did, by });
  const member = await g.members.fetch(did).catch(() => null);
  if (member) await member.roles.remove(EMPLOYEE_ROLE2, `Vir\xE9 par ${by}`).catch(() => {
  });
  const ch = await findCasier(g, did);
  if (ch) {
    await ch.permissionOverwrites.edit(did, { ViewChannel: false }).catch(() => {
    });
    if (!ch.name.startsWith("vire-")) await ch.setName(("vire-" + ch.name).slice(0, 100)).catch(() => {
    });
    await ch.send(`\u{1F6AA} Employ\xE9 vir\xE9 par **${by}**. Acc\xE8s au site retir\xE9, casier verrouill\xE9.`).catch(() => {
    });
  }
  return [
    res.ok ? "\u2705 Acc\xE8s au site retir\xE9." : `\u26A0\uFE0F Site : ${siteErr2(res)}.`,
    member ? "\u2705 R\xF4le employ\xE9 retir\xE9." : "\u26A0\uFE0F Membre introuvable sur le serveur.",
    ch ? "\u2705 Casier verrouill\xE9." : "\u2139\uFE0F Pas de casier trouv\xE9."
  ].join("\n");
}
var isStaff2 = (i) => i.member.roles.cache.has(STAFF_ROLE2) || i.memberPermissions.has(P5.Administrator);
var finish = (i, embed, text) => i.editReply({ embeds: [EmbedBuilder6.from(i.message.embeds[0]).setColor(embed).setFooter({ text })], components: [] });
async function onButton2(i) {
  if (!isStaff2(i)) return i.reply({ content: "\u26D4 R\xE9serv\xE9 \xE0 la direction.", flags: EPH2 });
  const [, action, did] = i.customId.split(":");
  const by = i.user.displayName;
  if (action === "refuse") {
    return i.showModal(new ModalBuilder2().setCustomId(`refuse:${did}`).setTitle("Refuser la fiche").addComponents(
      new ActionRowBuilder3().addComponents(new TextInputBuilder2().setCustomId("reason").setLabel("Motif (visible par l\u2019employ\xE9)").setStyle(TextInputStyle2.Short).setRequired(false).setMaxLength(200))
    ));
  }
  if (action === "fire") {
    return i.reply({
      flags: EPH2,
      content: `Virer <@${did}> ? Il perdra l'acc\xE8s au site et le r\xF4le employ\xE9.`,
      allowedMentions: { parse: [] },
      components: [new ActionRowBuilder3().addComponents(btn(`firego:${did}`, "Oui, virer", ButtonStyle2.Danger))]
    });
  }
  await i.deferUpdate();
  const res = await site2({ action: "approve", discord_id: did, by });
  if (!res.ok) return i.followUp({ content: `\u26A0\uFE0F Impossible : ${siteErr2(res)}.`, flags: EPH2 });
  await finish(i, 1276491, `\u2705 Accept\xE9e par ${by}`);
  const m = await i.guild.members.fetch(did).catch(() => null);
  const grade = m ? await syncMemberGrade(m) : null;
  await i.channel.send({ content: `\u2705 <@${did}> ta fiche a \xE9t\xE9 **valid\xE9e** ! Tu peux maintenant utiliser le site.` + (grade ? `
Grade attribu\xE9 d'apr\xE8s ton r\xF4le Discord : **${grade}**.` : "\n\u26A0\uFE0F Aucun r\xF4le de grade trouv\xE9 sur Discord : la direction doit te donner ton grade."), allowedMentions: { users: [did] } });
}
async function onFireConfirm(i) {
  if (!isStaff2(i)) return i.reply({ content: "\u26D4 R\xE9serv\xE9 \xE0 la direction.", flags: EPH2 });
  await i.deferUpdate();
  const out = await doFire(i.guild, i.customId.split(":")[1], i.user.displayName);
  await i.editReply({ content: out, components: [] });
}
async function onRefuse(i) {
  if (!isStaff2(i)) return i.reply({ content: "\u26D4 R\xE9serv\xE9 \xE0 la direction.", flags: EPH2 });
  const did = i.customId.split(":")[1], reason = i.fields.getTextInputValue("reason"), by = i.user.displayName;
  await i.deferUpdate();
  const res = await site2({ action: "refuse", discord_id: did, reason, by });
  if (!res.ok) return i.followUp({ content: `\u26A0\uFE0F Impossible : ${siteErr2(res)}.`, flags: EPH2 });
  await finish(i, 11740702, `\u274C Refus\xE9e par ${by}` + (reason ? ` : ${reason}` : ""));
  await i.channel.send({ content: `\u274C <@${did}> ta fiche a \xE9t\xE9 **refus\xE9e**${reason ? " : " + reason : ""}. Corrige-la sur le site et renvoie-la.`, allowedMentions: { users: [did] } });
}
var commands6 = [
  new SlashCommandBuilder6().setName("virer").setDescription("Vire un employ\xE9 (acc\xE8s au site retir\xE9, r\xF4le retir\xE9, casier verrouill\xE9)").addUserOption((o) => o.setName("membre").setDescription("L'employ\xE9 \xE0 virer").setRequired(true)),
  new SlashCommandBuilder6().setName("casier").setDescription("Commandes de secours des casiers").addSubcommand((s) => s.setName("creer").setDescription("Cr\xE9e (ou retrouve) le casier d\u2019un membre").addUserOption((o) => o.setName("membre").setDescription("Le membre").setRequired(true))).addSubcommand((s) => s.setName("reparer").setDescription("Recr\xE9e le webhook du casier et le r\xE9enregistre sur le site").addUserOption((o) => o.setName("membre").setDescription("Le membre").setRequired(true))).addSubcommand((s) => s.setName("fiche").setDescription("Reposte la fiche \xE0 valider dans le casier").addUserOption((o) => o.setName("membre").setDescription("Le membre").setRequired(true))).addSubcommand((s) => s.setName("sync").setDescription("Cr\xE9e les casiers manquants pour tous les employ\xE9s")).addSubcommand((s) => s.setName("fiches").setDescription("Envoie dans les casiers toutes les fiches d\xE9j\xE0 cr\xE9\xE9es sur le site")),
  new SlashCommandBuilder6().setName("sanction").setDescription("Sanctionne un employ\xE9 (avertissement, bl\xE2me ou convocation)").addStringOption((o) => o.setName("type").setDescription("Type de sanction").setRequired(true).addChoices({ name: "Avertissement", value: "Avertissement" }, { name: "Bl\xE2me", value: "Bl\xE2me" }, { name: "Convocation", value: "Convocation" })).addUserOption((o) => o.setName("membre").setDescription("L'employ\xE9 sanctionn\xE9").setRequired(true)).addStringOption((o) => o.setName("motif").setDescription("Motif de la sanction").setRequired(true).setMaxLength(500)).addStringOption((o) => o.setName("date").setDescription("Convocation : date (JJ/MM/AAAA ou \xAB demain \xBB)").setMaxLength(30)).addStringOption((o) => o.setName("heure").setDescription("Convocation : heure (ex. 21h30)").setMaxLength(10)).addStringOption((o) => o.setName("lieu").setDescription("Convocation : lieu").setMaxLength(80)),
  new SlashCommandBuilder6().setName("avis").setDescription("Donne ton avis").addIntegerOption((o) => o.setName("note").setDescription("Note de 1 \xE0 5").setRequired(true).setMinValue(1).setMaxValue(5)).addStringOption((o) => o.setName("message").setDescription("Ton avis").setRequired(true).setMaxLength(1e3)).addUserOption((o) => o.setName("employe").setDescription("L'employ\xE9 concern\xE9 (facultatif)")),
  new SlashCommandBuilder6().setName("rc").setDescription("Annonce l\u2019ouverture ou la fermeture des recrutements").addSubcommand((s) => s.setName("on").setDescription("Recrutements ouverts (RC ON)").addStringOption((o) => o.setName("details").setDescription("Infos facultatives (conditions, comment postuler\u2026)").setMaxLength(800))).addSubcommand((s) => s.setName("off").setDescription("Recrutements ferm\xE9s (RC OFF)").addStringOption((o) => o.setName("details").setDescription("Infos facultatives (motif, date de r\xE9ouverture\u2026)").setMaxLength(800))),
  new SlashCommandBuilder6().setName("check").setDescription("V\xE9rifications").addSubcommand((s) => s.setName("abs").setDescription("Absences en cours et \xE0 venir")),
  new SlashCommandBuilder6().setName("ventes").setDescription("Statistiques de ventes").addSubcommand((s) => s.setName("total").setDescription("Total des ventes de chaque employ\xE9 (semaine en cours par d\xE9faut)").addIntegerOption((o) => o.setName("semaine").setDescription("Quelle semaine ? Choisis dans la liste (cette semaine par d\xE9faut)").setAutocomplete(true)).addStringOption((o) => o.setName("salon").setDescription("ID du salon o\xF9 publier (sinon, visible par toi seul)").setMaxLength(25)))
].map((c) => c.setDefaultMemberPermissions(null).toJSON());
var SANCTION = {
  "Avertissement": { color: 15114496, icon: "\u26A0\uFE0F", terms: "Cet avertissement est inscrit \xE0 ton dossier. En cas de r\xE9cidive, une sanction plus lourde pourra \xEAtre prise (bl\xE2me, convocation, voire licenciement)." },
  "Bl\xE2me": { color: 14242846, icon: "\u{1F7E7}", terms: "Ce bl\xE2me est inscrit \xE0 ton dossier. Toute nouvelle faute entra\xEEnera une convocation et pourra mener \xE0 ton licenciement." },
  "Convocation": { color: 11740702, icon: "\u{1F4E8}", terms: "Ta pr\xE9sence \xE0 cette convocation est **obligatoire**. **Si tu ne te pr\xE9sentes pas \xE0 la convocation, tu seras licenci\xE9(e).**" }
};
async function cmdSanction(i) {
  const type = i.options.getString("type"), user = i.options.getUser("membre"), reason = i.options.getString("motif");
  const lieu = i.options.getString("lieu");
  let convoc = "", convocAt = "";
  if (type === "Convocation") {
    const d = parseDate(i.options.getString("date")), h = parseTime(i.options.getString("heure"));
    if (!d || !h) return i.editReply("\u26A0\uFE0F Pour une convocation, indique la **date** (ex. 28/11/2026 ou \xAB demain \xBB) et l\u2019**heure** (ex. 21h30) : un rappel part 1 h avant.");
    convocAt = `${d} ${h}`;
    convoc = `${frDate(d)} \xE0 ${h.replace(":", "h")}` + (lieu ? ` \xB7 ${lieu}` : "");
  }
  const by = i.user.displayName, cfg2 = SANCTION[type];
  const ch = await chan(i.guild, "sanctions");
  if (!ch) return i.editReply("\u26A0\uFE0F Salon des sanctions introuvable : r\xE8gle-le avec /config salon sanctions.");
  const res = await site2({ action: "sanction", discord_id: user.id, type, reason, convoc, convoc_at: convocAt, by });
  const embed = new EmbedBuilder6().setColor(cfg2.color).setTitle(`${cfg2.icon} ${type}`).setDescription(`Employ\xE9 concern\xE9 : <@${user.id}>`).addFields({ name: "Motif", value: reason });
  if (convoc) embed.addFields({ name: "Convocation", value: convoc });
  embed.addFields({ name: "\xC0 savoir", value: cfg2.terms }).setFooter({ text: `Prononc\xE9 par ${by}` }).setTimestamp();
  await ch.send({ content: `<@${user.id}>`, embeds: [embed], allowedMentions: { users: [user.id] } });
  return i.editReply(`\u2705 ${type} publi\xE9(e) dans <#${ch.id}>. ` + (res.ok ? "Elle appara\xEEt dans sa fiche sur le site." : `\u26A0\uFE0F Non enregistr\xE9e sur sa fiche : ${siteErr2(res)}.`));
}
async function cmdAvis(i) {
  const note = i.options.getInteger("note"), msg = i.options.getString("message"), emp = i.options.getUser("employe");
  const embed = new EmbedBuilder6().setColor(15114496).setTitle("\u2B50 Nouvel avis").setDescription(`${"\u2B50".repeat(note)}${"\u2606".repeat(5 - note)}  **${note}/5**

${msg}`).setFooter({ text: `Avis de ${i.user.displayName}` }).setTimestamp();
  if (emp) embed.addFields({ name: "Employ\xE9 concern\xE9", value: `<@${emp.id}>` });
  const ch = await chan(i.guild, "avis") || i.channel;
  await ch.send({ embeds: [embed], allowedMentions: { parse: [] } });
  return i.editReply("\u2705 Merci pour ton avis !");
}
async function cmdRc(i) {
  const on = i.options.getSubcommand() === "on", details = i.options.getString("details");
  const embed = new EmbedBuilder6().setColor(on ? 1276491 : 11740702).setTitle(on ? "\u{1F7E2} RC ON \xB7 Recrutements ouverts" : "\u{1F534} RC OFF \xB7 Recrutements ferm\xE9s").setDescription(on ? "Les recrutements de **Docktease** sont **ouverts** ! Tu veux rejoindre l'\xE9quipe ? Fais ta demande aupr\xE8s de la direction." : "Les recrutements de **Docktease** sont **ferm\xE9s** pour le moment. Merci de ne pas envoyer de candidature : la prochaine ouverture sera annonc\xE9e ici.").setFooter({ text: `Annonc\xE9 par ${i.user.displayName}` }).setTimestamp();
  if (details) embed.addFields({ name: "Informations", value: details });
  const ch = await chan(i.guild, "rc") || i.channel;
  await ch.send({ content: "@everyone", embeds: [embed], allowedMentions: { parse: ["everyone"] } });
  return i.editReply(on ? "\u2705 RC ON publi\xE9 : recrutements ouverts." : "\u2705 RC OFF publi\xE9 : recrutements ferm\xE9s.");
}
async function cmdCheckAbs(i) {
  const res = await site2({ action: "absences" });
  if (!res.ok) return i.editReply(`\u26A0\uFE0F Site : ${siteErr2(res)}.`);
  const fmt = (a) => `\u2022 **${a.employe || "\u2014"}**${a.discord_id ? ` (<@${a.discord_id}>)` : ""} \xB7 ${a.type} \xB7 ${frDate2(a.du)} \u2192 ${frDate2(a.au || a.du)}${a.statut === "En attente" ? " \xB7 \u23F3 en attente" : ""}`;
  const embed = new EmbedBuilder6().setColor(3108830).setTitle(`\u{1F5D3}\uFE0F Absences \xB7 ${frDate2(res.today)}`).addFields(
    { name: `En cours (${res.current.length})`, value: res.current.map(fmt).join("\n").slice(0, 1e3) || "Personne n'est absent aujourd'hui." },
    { name: `\xC0 venir (${res.upcoming.length})`, value: res.upcoming.map(fmt).join("\n").slice(0, 1e3) || "Aucune absence pr\xE9vue." }
  ).setFooter({ text: "Donn\xE9es du site \xB7 onglet Absences" });
  return i.editReply({ embeds: [embed] });
}
function weekChoices(query) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(/* @__PURE__ */ new Date());
  const add = (d, n) => {
    const x = /* @__PURE__ */ new Date(d + "T00:00:00Z");
    x.setUTCDate(x.getUTCDate() + n);
    return x.toISOString().slice(0, 10);
  };
  const monday = add(today, -(((/* @__PURE__ */ new Date(today + "T00:00:00Z")).getUTCDay() + 6) % 7));
  const short = (d) => d.slice(8, 10) + "/" + d.slice(5, 7);
  const all = Array.from({ length: 25 }, (_, n) => {
    const start2 = add(monday, -7 * n), when = n === 0 ? "Cette semaine" : n === 1 ? "Semaine derni\xE8re" : `Il y a ${n} semaines`;
    return { name: `${when} \xB7 ${short(start2)} \u2192 ${short(add(start2, 6))}`, value: n };
  });
  const q = String(query ?? "").trim().toLowerCase();
  return (q ? all.filter((c) => c.name.toLowerCase().includes(q) || String(c.value) === q) : all).slice(0, 25);
}
async function cmdVentes(i) {
  const week = Math.max(0, Math.min(104, i.options.getInteger("semaine") ?? 0)), salonId = (i.options.getString("salon") ?? "").trim();
  let target = null;
  if (salonId) {
    if (!/^\d{5,25}$/.test(salonId)) return i.editReply("\u26A0\uFE0F L'ID du salon doit \xEAtre un nombre (clic droit sur le salon \u203A Copier l'identifiant).");
    target = await i.guild.channels.fetch(salonId).catch(() => null);
    if (!target?.isTextBased?.()) return i.editReply("\u26A0\uFE0F Salon introuvable, ou je ne peux pas y \xE9crire.");
  }
  const res = await site2({ action: "ventes_total", week });
  if (!res.ok) return i.editReply(`\u26A0\uFE0F Site : ${siteErr2(res)}.`);
  const money2 = (n) => new Intl.NumberFormat("fr-FR").format(n) + " $";
  const t = res.totals, label2 = `${frDate2(res.start)} \u2192 ${frDate2(res.end)}`;
  const lines = res.employees.map((x, n) => {
    const nom = `${x.prenom} ${x.nom}`.trim() || x.name;
    return `**${n + 1}.** ${nom} (\`${x.discord_id}\`) \xB7 [Fiche](${SITE_URL2}/fiches#${x.uid}) \xB7 **${x.ventes}** vente(s)` + (x.vendues ? ` (${x.vendues} vendue(s) \xB7 **${money2(x.marge)}** ajout\xE9s)` : "") + (x.factures ? ` \xB7 \u{1F9FE} ${x.factures} facture(s) ${money2(x.factures_total)}` : "");
  });
  const chunks = [];
  let cur = "";
  for (const l of lines) {
    if (cur.length + l.length > 3500) {
      chunks.push(cur);
      cur = "";
    }
    cur += l + "\n";
  }
  chunks.push(cur || "Aucun employ\xE9 avec un compte sur le site.");
  const embeds = chunks.map((c, n) => {
    const em = new EmbedBuilder6().setColor(3108830).setDescription(c);
    if (n === 0) em.setTitle(`\u{1F4CA} Ventes \xB7 semaine du ${label2}`);
    if (n === chunks.length - 1) em.setFooter({ text: `${t.ventes} vente(s) \xB7 ${money2(t.marge)} ajout\xE9s \xE0 l'entreprise \xB7 factures ${money2(t.factures_total)}` });
    return em;
  });
  if (target) {
    for (const em of embeds) await target.send({ embeds: [em], allowedMentions: { parse: [] } });
    return i.editReply(`\u2705 Ventes de la semaine du ${label2} publi\xE9es dans <#${target.id}>.`);
  }
  await i.editReply({ embeds: [embeds[0]] });
  for (const em of embeds.slice(1)) await i.followUp({ embeds: [em], flags: EPH2 });
}
async function onCommand(i) {
  if (i.commandName !== "avis" && !isStaff2(i)) return i.reply({ content: "\u26D4 R\xE9serv\xE9 \xE0 la direction.", flags: EPH2 });
  await i.deferReply({ flags: EPH2 });
  const g = i.guild;
  if (i.commandName === "sanction") return cmdSanction(i);
  if (i.commandName === "avis") return cmdAvis(i);
  if (i.commandName === "rc") return cmdRc(i);
  if (i.commandName === "check") return cmdCheckAbs(i);
  if (i.commandName === "ventes") return cmdVentes(i);
  if (i.commandName === "virer") {
    const u = i.options.getUser("membre");
    return i.editReply({ content: `**${u.displayName}**
` + await doFire(g, u.id, i.user.displayName) });
  }
  const sub = i.options.getSubcommand();
  if (sub === "sync") {
    const members = (await allMembers(g)).filter((m) => !m.user.bot && m.roles.cache.has(EMPLOYEE_ROLE2));
    let made = 0, fail2 = 0;
    for (const m of members.values()) {
      try {
        if ((await ensureCasier(m)).created) made++;
      } catch (err) {
        fail2++;
        console.error(err);
      }
    }
    return i.editReply(`\u2705 ${members.size} employ\xE9(s) v\xE9rifi\xE9(s) : ${made} casier(s) cr\xE9\xE9(s)` + (fail2 ? `, ${fail2} erreur(s) (voir les logs du bot).` : "."));
  }
  if (sub === "fiches") return i.editReply(await syncFiches(g));
  const member = await g.members.fetch(i.options.getUser("membre").id).catch(() => null);
  if (!member) return i.editReply("\u26A0\uFE0F Ce membre n'est pas sur le serveur.");
  if (sub === "creer") {
    const { channel, created } = await ensureCasier(member);
    return i.editReply(`${created ? "\u2705 Casier cr\xE9\xE9" : "\u2139\uFE0F Le casier existait d\xE9j\xE0"} : <#${channel.id}>`);
  }
  if (sub === "reparer") {
    const { channel } = await ensureCasier(member);
    await ensureWebhook(channel, true);
    return i.editReply(`\u2705 Webhook recr\xE9\xE9 et r\xE9enregistr\xE9 : <#${channel.id}>`);
  }
  if (sub === "fiche") {
    const info = await site2({ action: "info", discord_id: member.id });
    if (!info.ok) return i.editReply(`\u26A0\uFE0F ${siteErr2(info)}.`);
    if (info.status !== "pending" || !info.profile) return i.editReply(`\u2139\uFE0F Pas de fiche en attente (statut : ${info.status}).`);
    const ch = await postFiche(member, info.profile);
    return i.editReply(`\u2705 Fiche post\xE9e dans <#${ch.id}>`);
  }
}
client.on("guildMemberUpdate", async (oldM, newM) => {
  if (newM.guild.id !== GUILD_ID2 || newM.user.bot || !newM.roles.cache.has(EMPLOYEE_ROLE2)) return;
  if (!oldM.partial && oldM.roles.cache.has(EMPLOYEE_ROLE2)) return;
  try {
    await ensureCasier(newM);
  } catch (err) {
    await alertStaff(`\u26A0\uFE0F Casier non cr\xE9\xE9 pour <@${newM.id}> (${err.message}). Utilisez /casier creer.`);
  }
});
client.on("voiceStateUpdate", async (oldS, newS) => {
  if (!newS.channelId || newS.channelId === oldS.channelId || newS.guild.id !== GUILD_ID2) return;
  const m = newS.member;
  if (!m || m.user.bot || m.roles.cache.has(EMPLOYEE_ROLE2)) return;
  const radioId = chanId("radio"), isRadio = radioId ? newS.channelId === radioId : norm2(newS.channel?.name ?? "").includes("radio");
  if (!isRadio) return;
  const role = chanId("client_role") ? newS.guild.roles.cache.get(chanId("client_role")) : newS.guild.roles.cache.find((r) => norm2(r.name) === "client");
  if (!role || m.roles.cache.has(role.id)) return;
  await m.roles.add(role, "A rejoint la radio").catch((err) => console.error("R\xF4le Client :", err.message));
});
client.on("guildMemberUpdate", async (oldM, newM) => {
  if (newM.guild.id !== GUILD_ID2 || newM.user.bot) return;
  if (!oldM.partial && oldM.roles.cache.size === newM.roles.cache.size && oldM.roles.cache.every((_, id) => newM.roles.cache.has(id))) return;
  await syncMemberGrade(newM).catch((err) => console.error("Synchro grade :", err.message));
});
client.on("guildMemberAdd", async (m) => {
  if (m.guild.id !== GUILD_ID2 || m.user.bot) return;
  const ch = await chan(m.guild, "bienvenue") ?? m.guild.channels.cache.find((c) => c.type === ChannelType4.GuildText && /bienvenue/i.test(c.name.normalize("NFKD")));
  if (!ch) return;
  const embed = new EmbedBuilder6().setColor(3108830).setTitle("\u{1F44B} Bienvenue sur Docktease !").setDescription(`Bienvenue <@${m.id}>, tu es notre **${m.guild.memberCount}e** membre !

Prends le temps de lire le r\xE8glement. Si tu rejoins l'\xE9quipe, ton casier personnel sera cr\xE9\xE9 automatiquement d\xE8s que tu recevras le r\xF4le employ\xE9, puis tu pourras remplir ta fiche sur le site.`).setThumbnail(m.user.displayAvatarURL()).setTimestamp();
  await ch.send({ content: `<@${m.id}>`, embeds: [embed], allowedMentions: { users: [m.id] } }).catch((err) => console.error("Bienvenue :", err.message));
});
client.on("interactionCreate", async (i) => {
  try {
    for (const m of MODS) if (await m.interaction(i)) return;
    if (i.isAutocomplete()) {
      if (i.commandName === "ventes") await i.respond(weekChoices(i.options.getFocused()));
    } else if (i.isChatInputCommand()) await onCommand(i);
    else if (i.isButton() && i.customId.startsWith("fiche:")) await onButton2(i);
    else if (i.isButton() && i.customId.startsWith("firego:")) await onFireConfirm(i);
    else if (i.isModalSubmit() && i.customId.startsWith("refuse:")) await onRefuse(i);
  } catch (err) {
    console.error(err);
    const msg = { content: `\u26A0\uFE0F Erreur : ${err.message}`, flags: EPH2 };
    (i.deferred || i.replied ? i.followUp(msg) : i.reply(msg)).catch(() => {
    });
  }
});
var statusLog = async (color, title, desc, wait = 4e3) => {
  try {
    const ch = await chan(guild2(), "statut") || await chan(guild2(), "logs");
    if (!ch) return;
    const dep = process.env.RAILWAY_DEPLOYMENT_ID ? ` \xB7 d\xE9ploiement \`${process.env.RAILWAY_DEPLOYMENT_ID.slice(0, 8)}\`` : "";
    const e = new EmbedBuilder5().setColor(color).setTitle(title).setDescription(desc + dep).setTimestamp();
    await Promise.race([ch.send({ embeds: [e], allowedMentions: { parse: [] } }), new Promise((r) => setTimeout(r, wait))]);
  } catch (err) {
    console.error("Log de statut :", err.message);
  }
};
var downTimer = null, wasDown = false, stopping = false;
client.on("shardDisconnect", (ev) => {
  if (stopping) return;
  console.error("Gateway d\xE9connect\xE9e (code " + ev?.code + ")");
  clearTimeout(downTimer);
  downTimer = setTimeout(() => {
    wasDown = true;
    statusLog(16098851, "\u{1F7E0} Connexion perdue", "Le bot a perdu la connexion \xE0 Discord, reconnexion en cours\u2026");
  }, 3e4);
});
client.on("shardResume", () => {
  clearTimeout(downTimer);
  if (wasDown) {
    wasDown = false;
    statusLog(5763719, "\u{1F7E2} Reconnect\xE9", "Le bot est de nouveau connect\xE9 \xE0 Discord.");
  }
});
var shutdown = async (sig) => {
  if (stopping) return;
  stopping = true;
  await monitorOffline();
  console.log(sig + " re\xE7u : arr\xEAt du bot");
  await statusLog(15548997, "\u{1F534} Bot hors ligne", "Arr\xEAt en cours (red\xE9ploiement, red\xE9marrage ou arr\xEAt manuel). Retour dans quelques instants s\u2019il s\u2019agit d\u2019un red\xE9ploiement.");
  process.exit(0);
};
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("uncaughtException", async (err) => {
  console.error(err);
  if (!stopping) {
    stopping = true;
    await statusLog(15548997, "\u{1F4A5} Crash du bot", ("```" + String(err?.stack || err).slice(0, 900) + "```"));
  }
  process.exit(1);
});
var lastRej = 0;
process.on("unhandledRejection", (err) => {
  console.error(err);
  if (Date.now() - lastRej > 6e5) {
    lastRej = Date.now();
    statusLog(16098851, "\u26A0\uFE0F Erreur non g\xE9r\xE9e", ("```" + String(err?.message || err).slice(0, 900) + "```"));
  }
});
var STARTED_AT = Date.now();
var mon = { total: 0, hour: 0, errors: 0, byCmd: {}, msg: null };
client.on("interactionCreate", (i) => {
  if (i.isChatInputCommand()) {
    mon.total++;
    mon.hour++;
    mon.byCmd[i.commandName] = (mon.byCmd[i.commandName] || 0) + 1;
  }
});
var fmtUp = (ms) => {
  const m = Math.floor(ms / 6e4), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60);
  return (d ? d + " j " : "") + (h || d ? h + " h " : "") + m % 60 + " min";
};
async function monitorEmbed(online) {
  const g = guild2();
  let apiMs = null;
  if (online) {
    const t = Date.now();
    const r = await site({ action: "catalogue_get" }).catch(() => ({ ok: false }));
    apiMs = r.ok ? Date.now() - t : null;
  }
  const ping = client.ws.ping >= 0 ? Math.round(client.ws.ping) + " ms" : "\u2014";
  const top = Object.entries(mon.byCmd).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([n, c]) => `/${n} (${c})`).join(", ") || "\u2014";
  const next = Math.floor((Date.now() + 36e5) / 1e3);
  const e = new EmbedBuilder5().setColor(online ? 5763719 : 15548997).setTitle(online ? "\u{1F7E2} Bot en ligne" : "\u{1F534} Bot hors ligne").setTimestamp().addFields(
    { name: "\u23F1\uFE0F En ligne depuis", value: fmtUp(Date.now() - STARTED_AT), inline: true },
    { name: "\u{1F4E1} Latence Discord", value: ping, inline: true },
    { name: "\u{1F310} R\xE9ponse du site", value: apiMs == null ? online ? "\u26A0\uFE0F injoignable" : "\u2014" : apiMs + " ms", inline: true },
    { name: "\u2328\uFE0F Commandes (derni\xE8re heure)", value: String(mon.hour), inline: true },
    { name: "\u2328\uFE0F Commandes (depuis le d\xE9marrage)", value: String(mon.total), inline: true },
    { name: "\u{1F465} Membres", value: String(g?.memberCount ?? "?"), inline: true },
    { name: "\u{1F6A2} Catalogue", value: `${catalogue.boats.length} bateaux \xB7 ${catalogue.locs.length} locations`, inline: true },
    { name: "\u{1F4BE} M\xE9moire", value: Math.round(process.memoryUsage().rss / 1048576) + " Mo", inline: true },
    { name: "\u{1F3C6} Les plus utilis\xE9es", value: top.slice(0, 1000) }
  );
  if (online) e.setDescription(`Prochaine mise \xE0 jour <t:${next}:R>`);
  else e.setDescription("Le bot est arr\xEAt\xE9 (red\xE9ploiement, red\xE9marrage ou arr\xEAt manuel).");
  if (process.env.RAILWAY_DEPLOYMENT_ID) e.setFooter({ text: "D\xE9ploiement " + process.env.RAILWAY_DEPLOYMENT_ID.slice(0, 8) });
  return e;
}
async function monitorPost() {
  try {
    const ch = await chan(guild2(), "monitoring");
    if (!ch) return;
    const msg = await ch.send({ embeds: [await monitorEmbed(true)], allowedMentions: { parse: [] } });
    mon.hour = 0;
    mon.msg = msg;
    const old = await ch.messages.fetch({ limit: 50 }).catch(() => null);
    if (old) for (const m of old.values()) if (m.id !== msg.id && m.author.id === client.user.id) await m.delete().catch(() => {
    });
  } catch (err) {
    console.error("Rapport horaire :", err.message);
  }
}
async function monitorOffline() {
  try {
    if (!mon.msg) return;
    await Promise.race([mon.msg.edit({ embeds: [await monitorEmbed(false)] }), new Promise((r) => setTimeout(r, 3e3))]);
  } catch {
  }
}
client.once("clientReady", async () => {
  const g = guild2();
  if (!g) {
    console.error("Le bot n\u2019est pas dans ce serveur (GUILD_ID incorrect ?)");
    process.exit(1);
  }
  try {
    await loadConfig();
    await refreshCatalogue();
    const set = await g.commands.set([...commands6, ...MODS.flatMap((m) => m.commands.map((c) => c.toJSON()))]);
    console.log("Commandes enregistr\xE9es : " + [...set.values()].map((c) => "/" + c.name).join(" "));
  } catch (err) {
    console.error("\u26A0\uFE0F Commandes NON enregistr\xE9es : " + err.message, JSON.stringify(err.rawError?.errors ?? {}).slice(0, 800));
    await alertStaff("\u26A0\uFE0F Les commandes du bot n'ont pas pu \xEAtre enregistr\xE9es : " + err.message);
  }
  const members = await allMembers(g);
  let made = 0;
  for (const m of members.values()) {
    if (m.user.bot || !m.roles.cache.has(EMPLOYEE_ROLE2)) continue;
    try {
      if ((await ensureCasier(m)).created) made++;
    } catch (err) {
      console.error(err);
    }
  }
  console.log(`Bot pr\xEAt : ${client.user.tag} \xB7 ${made} casier(s) rattrap\xE9(s)`);
  await statusLog(5763719, "\u{1F7E2} Bot en ligne", `${client.user.tag} est d\xE9marr\xE9 \xB7 ${made} casier(s) rattrap\xE9(s) \xB7 ${client.guilds.cache.get(GUILD_ID2)?.memberCount ?? "?"} membres`);
  await syncAllGrades(g).catch((err) => console.error("Synchro grades :", err.message));
  await monitorPost();
  setInterval(monitorPost, 60 * 6e4);
  setInterval(() => syncAllGrades(guild2()).catch((err) => console.error("Synchro grades :", err.message)), 10 * 60 * 1e3);
  await lockReports(g);
  start();
});
async function handleEvent(b) {
  const g = guild2();
  if (b.type === "service") await postService(g, String(b.discord_id ?? ""), !!b.on, b.ms ?? 0);
  else if (b.type === "annonce") await postAnnonce(g, b);
  else if (b.type === "blacklist") {
    const done = await banBlacklisted(g, String(b.discord_id), b.reason);
    await logToChannel(new EmbedBuilder6().setColor(11740702).setTitle("\u{1F6AB} Blacklist (depuis le site)").setTimestamp().setDescription(`\`${b.discord_id}\` ajout\xE9 par ${b.by} : ${b.reason}
${done ? "Banni du serveur." : "Pas banni (absent du serveur ou permission manquante)."}`));
  }
}
var same = (a, b) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
http.createServer(async (req, res) => {
  const out = (code, o) => {
    res.writeHead(code, { "Content-Type": "application/json" });
    res.end(JSON.stringify(o));
  };
  if (req.method === "GET") return out(200, { ok: true });
  if (req.method !== "POST" || !["/fiche", "/sync", "/event"].includes(req.url)) return out(404, { ok: false });
  if (!same(String(req.headers["x-api-key"] ?? ""), API_KEY2)) return out(401, { ok: false });
  try {
    const body = JSON.parse(Buffer.concat(await req.toArray()).toString() || "{}");
    if (req.url === "/event") {
      await handleEvent(body);
      return out(200, { ok: true });
    }
    const member = await guild2().members.fetch(String(body.discord_id)).catch(() => null);
    if (!member) return out(404, { ok: false, error: "membre introuvable" });
    if (req.url === "/sync") await syncMemberGrade(member);
    else await postFiche(member, body.profile ?? {});
    out(200, { ok: true });
  } catch (err) {
    console.error(err);
    await alertStaff(`\u26A0\uFE0F Fiche non post\xE9e : ${err.message}`);
    out(500, { ok: false });
  }
}).listen(PORT, () => console.log("Serveur HTTP du bot sur le port " + PORT));
var tokenBotId = (() => {
  try {
    return Buffer.from(TOKEN.split(".")[0], "base64").toString();
  } catch {
    return "?";
  }
})();
console.log(`Token re\xE7u : ${TOKEN.length} caract\xE8res, ${TOKEN.split(".").length} parties \xB7 il appartient au bot ID ${tokenBotId} (doit \xEAtre \xE9gal \xE0 l'Application ID du portail Discord)`);
client.login(TOKEN).catch((err) => {
  console.error(`Connexion refus\xE9e par Discord : ${err.message}`);
  console.error("\u2192 Portail Discord \u203A onglet Bot (pas OAuth2) \u203A Reset Token \u203A Copy, puis recolle-le dans DISCORD_TOKEN sur Railway.");
  process.exit(1);
});
