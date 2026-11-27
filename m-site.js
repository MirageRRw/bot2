// Commandes qui reprennent les fonctions du site (mêmes permissions par grade que sur le site) + service + annonces + tâches de fond.
import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import {
  EPH, SITE_URL, site, siteErr, isStaff, DENIED, chan, guild, norm, money, fmtDur, frDate, parseDate, dm,
  catalogue, refreshCatalogue, suggest,
} from './lib.js';

const GRADES = ['Patron', 'Co-patron', 'Ressources Humaines', 'Manager', 'Mécanicien Naval', 'Vendeur confirmé', 'Vendeur en test'];
const STATUTS = { approved: 'Validée', pending: 'En attente', refused: 'Refusée', fiche: 'Pas encore remplie', fired: 'Viré' };
const BLUE = 0x2F6FDE;
const fail = (i, res) => i.editReply((res.error === 'forbidden' ? '⛔ ' : '⚠️ ') + siteErr(res) + (/[.!?]$/.test(siteErr(res)) ? '' : '.'));
const strOpt = (o, name, desc, req = false) => o.setName(name).setDescription(desc).setRequired(req);

export const commands = [
  new SlashCommandBuilder().setName('clockin').setDescription('Prendre ton service'),
  new SlashCommandBuilder().setName('clockout').setDescription('Terminer ton service'),
  new SlashCommandBuilder().setName('compte').setDescription('Ton compte : fiche, téléphone, heures de service')
    .addStringOption((o) => strOpt(o, 'telephone', 'Ton numéro de téléphone (pour le modifier)').setMaxLength(20)),
  new SlashCommandBuilder().setName('vente').setDescription('Enregistre une vente de bateau')
    .addStringOption((o) => strOpt(o, 'bateau', 'Le bateau vendu', true).setAutocomplete(true))
    .addStringOption((o) => strOpt(o, 'client', 'Nom du client', true).setMaxLength(120))
    .addStringOption((o) => strOpt(o, 'statut', 'Statut (Vendu par défaut)').addChoices(
      { name: 'Vendu', value: 'Vendu' }, { name: 'Offre', value: 'Offre' }, { name: 'Compromis', value: 'Compromis' }, { name: 'Annulée', value: 'Annulée' })),
  new SlashCommandBuilder().setName('facture').setDescription('Facture double de clé, carte grise ou bouteilles d’oxygène')
    .addStringOption((o) => strOpt(o, 'client', 'Nom du client', true).setMaxLength(120))
    .addIntegerOption((o) => o.setName('cle').setDescription('Nombre de doubles de clé').setMinValue(0).setMaxValue(99))
    .addIntegerOption((o) => o.setName('carte').setDescription('Nombre de changements de carte grise').setMinValue(0).setMaxValue(99))
    .addIntegerOption((o) => o.setName('oxygene').setDescription("Nombre de bouteilles d'oxygène").setMinValue(0).setMaxValue(99)),
  new SlashCommandBuilder().setName('location').setDescription('Enregistre une location de bateau')
    .addStringOption((o) => strOpt(o, 'bateau', 'Le bateau loué', true).setAutocomplete(true))
    .addStringOption((o) => strOpt(o, 'locataire', 'Nom du locataire', true).setMaxLength(120))
    .addStringOption((o) => strOpt(o, 'debut', 'Début (JJ/MM/AAAA ou « demain »), aujourd’hui par défaut'))
    .addStringOption((o) => strOpt(o, 'fin', 'Fin (JJ/MM/AAAA)'))
    .addStringOption((o) => strOpt(o, 'statut', 'Statut (En cours par défaut)').addChoices(
      { name: 'À venir', value: 'À venir' }, { name: 'En cours', value: 'En cours' }, { name: 'Terminée', value: 'Terminée' })),
  new SlashCommandBuilder().setName('absence').setDescription('Déclare une absence')
    .addStringOption((o) => strOpt(o, 'type', 'Type d’absence', true).addChoices(
      { name: 'Congé payé', value: 'Congé payé' }, { name: 'Maladie', value: 'Maladie' }, { name: 'Sans solde', value: 'Sans solde' }, { name: 'Autre', value: 'Autre' }))
    .addStringOption((o) => strOpt(o, 'du', 'Premier jour (JJ/MM/AAAA ou « demain »)', true))
    .addStringOption((o) => strOpt(o, 'au', 'Dernier jour (JJ/MM/AAAA)', true)),
  new SlashCommandBuilder().setName('note').setDescription('Envoie une note de frais')
    .addStringOption((o) => strOpt(o, 'motif', 'Motif de la dépense', true).setMaxLength(200))
    .addNumberOption((o) => o.setName('montant').setDescription('Montant en $').setRequired(true).setMinValue(1)),
  new SlashCommandBuilder().setName('effectif').setDescription("Liste l'effectif de l'entreprise"),
  new SlashCommandBuilder().setName('fiche').setDescription('Affiche une fiche employé (la tienne par défaut)')
    .addUserOption((o) => o.setName('membre').setDescription('Employé (réservé à la direction)')),
  new SlashCommandBuilder().setName('grade').setDescription("Change le grade d'un employé (site + rôle Discord)")
    .addUserOption((o) => o.setName('membre').setDescription("L'employé").setRequired(true))
    .addStringOption((o) => strOpt(o, 'grade', 'Nouveau grade', true).addChoices(...GRADES.map((g) => ({ name: g, value: g })))),
  new SlashCommandBuilder().setName('catalogue').setDescription('Catalogue des bateaux et des prix')
    .addSubcommand((s) => s.setName('voir').setDescription('Voir les bateaux, les prix et les locations'))
    .addSubcommand((s) => s.setName('modifier').setDescription('Modifier un bateau (direction)')
      .addStringOption((o) => strOpt(o, 'bateau', 'Le bateau', true).setAutocomplete(true))
      .addNumberOption((o) => o.setName('prix').setDescription('Prix total').setMinValue(0))
      .addNumberOption((o) => o.setName('marge').setDescription("Marge = argent ajouté à l'entreprise").setMinValue(0))
      .addNumberOption((o) => o.setName('coffre').setDescription('Capacité du coffre (kg)').setMinValue(0)))
    .addSubcommand((s) => s.setName('prix').setDescription('Modifier les prix des factures (direction)')
      .addNumberOption((o) => o.setName('cle').setDescription('Double de clé').setMinValue(0))
      .addNumberOption((o) => o.setName('carte').setDescription('Changement de carte grise').setMinValue(0))
      .addNumberOption((o) => o.setName('oxygene').setDescription("Bouteille d'oxygène (l'unité)").setMinValue(0))),
  new SlashCommandBuilder().setName('stats').setDescription('Tes ventes et tes heures de la semaine')
    .addUserOption((o) => o.setName('membre').setDescription('Employé (réservé à la direction)')),
  new SlashCommandBuilder().setName('logs').setDescription('Derniers évènements du site')
    .addIntegerOption((o) => o.setName('nombre').setDescription('Combien (10 par défaut)').setMinValue(1).setMaxValue(25)),
  new SlashCommandBuilder().setName('annonce').setDescription('Publie une annonce (site + Discord)')
    .addStringOption((o) => strOpt(o, 'titre', "Titre de l'annonce", true).setMaxLength(120))
    .addStringOption((o) => strOpt(o, 'texte', "Texte de l'annonce", true).setMaxLength(1800))
    .addBooleanOption((o) => o.setName('ping').setDescription('Mentionner @everyone')),
];

const ficheEmbed = (r, self) => {
  const e = new EmbedBuilder().setColor(BLUE).setTitle(`👤 ${r.name}`).addFields(
    { name: 'Grade', value: r.grade || '—', inline: true }, { name: 'Fiche', value: STATUTS[r.status] ?? r.status, inline: true },
    { name: 'Téléphone', value: r.phone || '—', inline: true }, { name: 'Heures cette semaine', value: fmtDur(r.week_ms), inline: true },
    { name: 'Sanctions', value: String(r.sanctions_count), inline: true });
  if (r.profile) e.addFields({ name: 'Identité', value: `${r.profile.prenom ?? ''} ${r.profile.nom ?? ''} · né(e) le ${frDate(r.profile.naissance)}`.trim() });
  if (r.sanctions?.length) e.addFields({ name: 'Dernières sanctions', value: r.sanctions.map((s) => `• ${s.type} · ${s.reason}`.slice(0, 200)).join('\n') });
  return e.addFields({ name: 'Site', value: `[${self ? 'Mon compte' : 'Fiche'}](${SITE_URL}${self ? '/compte' : '/fiches#' + r.uid})` });
};

export async function postService(g, userId, on, ms, auto = false) {
  const ch = await chan(g, 'service');
  if (!ch || !userId) return;
  const e = new EmbedBuilder().setColor(on ? 0x137A4B : 0xB3261E).setTitle(on ? '🟢 Prise de service' : '🔴 Fin de service').setTimestamp()
    .setDescription(`<@${userId}>` + (on ? '' : ` · durée **${fmtDur(ms)}**`) + (auto ? '\n⏱️ Fermé automatiquement après 6 h.' : ''));
  await ch.send({ embeds: [e], allowedMentions: { parse: [] } }).catch(() => {});
}
export async function postAnnonce(g, { title, body, by, ping }) {
  const ch = await chan(g, 'annonces');
  if (!ch) return false;
  const e = new EmbedBuilder().setColor(0xE6A100).setTitle(`📢 ${title}`).setDescription(body).setFooter({ text: `Annonce de ${by}` }).setTimestamp();
  await ch.send({ content: ping ? '@everyone' : undefined, embeds: [e], allowedMentions: ping ? { parse: ['everyone'] } : { parse: [] } });
  return ch;
}

async function clock(i, on) {
  const res = await site({ action: 'service', discord_id: i.user.id, mode: on ? 'on' : 'off' });
  if (!res.ok) return fail(i, res);
  if (res.state === 'already_on') return i.editReply(`ℹ️ Tu es déjà en service depuis <t:${Math.floor(res.since / 1000)}:R>.`);
  if (res.state === 'already_off') return i.editReply("ℹ️ Tu n'es pas en service.");
  await postService(i.guild, i.user.id, on, res.ms);
  return i.editReply(on ? '🟢 Tu es en service. Pense à faire /clockout (ou le bouton du site) à la fin.' : `🔴 Fin de service enregistrée : **${fmtDur(res.ms)}**.`);
}

const handlers = {
  clockin: (i) => clock(i, true),
  clockout: (i) => clock(i, false),
  async compte(i) {
    const phone = i.options.getString('telephone');
    if (phone) { const r = await site({ action: 'cmd_phone', as: i.user.id, phone }); if (!r.ok) return fail(i, r); }
    const r = await site({ action: 'cmd_fiche', as: i.user.id });
    return r.ok ? i.editReply({ content: phone ? '✅ Numéro enregistré.' : undefined, embeds: [ficheEmbed(r, true)] }) : fail(i, r);
  },
  async vente(i) {
    const r = await site({ action: 'cmd_vente', as: i.user.id, bien: i.options.getString('bateau'), client: i.options.getString('client'), statut: i.options.getString('statut') });
    return r.ok ? i.editReply(`✅ Vente enregistrée : **${r.boat}** (${r.statut}) · argent ajouté à l'entreprise **${money(r.marge)}**. Elle apparaît dans ton casier.`) : fail(i, r);
  },
  async facture(i) {
    const r = await site({ action: 'cmd_facture', as: i.user.id, client: i.options.getString('client'), cle: i.options.getInteger('cle'), carte: i.options.getInteger('carte'), oxy: i.options.getInteger('oxygene') });
    return r.ok ? i.editReply(`✅ Facture enregistrée : ${r.cle} clé(s), ${r.carte} carte(s) grise(s), ${r.oxy} bouteille(s) · total **${money(r.total)}**.`) : fail(i, r);
  },
  async location(i) {
    const debut = i.options.getString('debut') ? parseDate(i.options.getString('debut')) : '', fin = i.options.getString('fin') ? parseDate(i.options.getString('fin')) : '';
    if (debut === null || fin === null) return i.editReply('⚠️ Date invalide : écris-la comme 25/12/2026, 25/12 ou « demain ».');
    const r = await site({ action: 'cmd_location', as: i.user.id, bien: i.options.getString('bateau'), locataire: i.options.getString('locataire'), debut, fin, statut: i.options.getString('statut') });
    return r.ok ? i.editReply(`✅ Location enregistrée : **${r.boat}** du ${frDate(r.debut)} au ${frDate(r.fin)} · **${money(r.loyer)}** à facturer.`) : fail(i, r);
  },
  async absence(i) {
    const du = parseDate(i.options.getString('du')), au = parseDate(i.options.getString('au'));
    if (!du || !au) return i.editReply('⚠️ Date invalide : écris-la comme 25/12/2026, 25/12 ou « demain ».');
    const r = await site({ action: 'cmd_absence', as: i.user.id, type: i.options.getString('type'), du, au });
    return r.ok ? i.editReply(`✅ Absence déclarée (${r.type}) du ${frDate(r.du)} au ${frDate(r.au)}. Elle est en attente de validation.`) : fail(i, r);
  },
  async note(i) {
    const r = await site({ action: 'cmd_note', as: i.user.id, motif: i.options.getString('motif'), montant: i.options.getNumber('montant') });
    return r.ok ? i.editReply(`✅ Note de frais envoyée : ${r.motif} · **${money(r.montant)}** (en attente de validation).`) : fail(i, r);
  },
  async effectif(i) {
    const r = await site({ action: 'cmd_effectif', as: i.user.id });
    if (!r.ok) return fail(i, r);
    const e = new EmbedBuilder().setColor(BLUE).setTitle(`👥 Effectif · ${r.total}`).setDescription(r.rows.map((x) => `• **${x.nom}** · ${x.poste || '—'}${x.tel ? ' · ' + x.tel : ''}`).join('\n').slice(0, 4000) || 'Aucun employé enregistré.');
    return i.editReply({ embeds: [e] });
  },
  async fiche(i) {
    const m = i.options.getUser('membre');
    const r = await site({ action: 'cmd_fiche', as: i.user.id, target: m?.id });
    return r.ok ? i.editReply({ embeds: [ficheEmbed(r, !m || m.id === i.user.id)] }) : fail(i, r);
  },
  async grade(i) {
    const m = i.options.getUser('membre'), grade = i.options.getString('grade');
    const r = await site({ action: 'cmd_grade', as: i.user.id, target: m.id, grade });
    if (!r.ok) return fail(i, r);
    let note = '';
    const member = await i.guild.members.fetch(m.id).catch(() => null), roles = i.guild.roles.cache;
    if (member) {
      const want = roles.find((x) => norm(x.name) === norm(grade));
      for (const g of GRADES) {
        const role = roles.find((x) => norm(x.name) === norm(g));
        if (role && role.id !== want?.id && member.roles.cache.has(role.id)) await member.roles.remove(role).catch(() => { note = ' ⚠️ Un ancien rôle n’a pas pu être retiré.'; });
      }
      if (want) await member.roles.add(want).catch(() => { note += ' ⚠️ Rôle Discord non donné (mon rôle est trop bas).'; });
      else note += ` ⚠️ Aucun rôle Discord nommé « ${grade} » : la synchronisation automatique risque de remettre l'ancien grade.`;
    }
    return i.editReply(`✅ ${r.name} est maintenant **${r.grade}** sur le site.${note}`);
  },
  async catalogue(i) {
    const sub = i.options.getSubcommand();
    const body = { action: 'cmd_catalogue', as: i.user.id, mode: sub === 'voir' ? 'view' : sub === 'modifier' ? 'boat' : 'prices' };
    if (sub === 'modifier') Object.assign(body, { nom: i.options.getString('bateau'), prix: i.options.getNumber('prix'), marge: i.options.getNumber('marge'), coffre: i.options.getNumber('coffre') });
    if (sub === 'prix') Object.assign(body, { cle: i.options.getNumber('cle'), carte: i.options.getNumber('carte'), oxy: i.options.getNumber('oxygene') });
    const r = await site(body);
    if (!r.ok) return fail(i, r);
    await refreshCatalogue();
    const lines = r.boats.map((b) => `**${b.nom}** · ${money(b.prix)} · coffre ${b.coffre} kg${r.admin ? ` · marge ${money(b.marge)}` : ''}`);
    const e = new EmbedBuilder().setColor(BLUE).setTitle('🚢 Catalogue').setDescription(lines.join('\n').slice(0, 4000))
      .addFields({ name: 'Prestations', value: `Double de clé ${money(r.prices.cle)} · Carte grise ${money(r.prices.carte)} · Oxygène ${money(r.prices.oxy)}` });
    if (r.locs.length) e.addFields({ name: 'En location', value: r.locs.map((l) => `${l.nom} · ${money(l.prix)}`).join('\n').slice(0, 1000) });
    return i.editReply({ content: sub === 'voir' ? undefined : '✅ Catalogue mis à jour.', embeds: [e] });
  },
  async stats(i) {
    const m = i.options.getUser('membre');
    const r = await site({ action: 'cmd_stats', as: i.user.id, target: m?.id });
    if (!r.ok) return fail(i, r);
    const line = (w) => `**${w.ventes}** vente(s) (${w.vendues} vendue(s)) · **${money(w.marge)}** ajoutés\n🧾 ${w.factures} facture(s) · ${money(w.factures_total)}\n⚓ ${w.locations} location(s) · ${money(w.loyers)}`;
    const e = new EmbedBuilder().setColor(BLUE).setTitle(`📈 Stats · ${r.name}`).addFields(
      { name: `Cette semaine (${frDate(r.week.start)} → ${frDate(r.week.end)})`, value: line(r.week) + `\n⏱️ ${fmtDur(r.hours)} de service` },
      { name: `Semaine dernière (${frDate(r.prev.start)} → ${frDate(r.prev.end)})`, value: line(r.prev) + `\n⏱️ ${fmtDur(r.hours_prev)} de service` });
    return i.editReply({ embeds: [e] });
  },
  async logs(i) {
    const r = await site({ action: 'cmd_logs', as: i.user.id, n: i.options.getInteger('nombre') ?? 10 });
    if (!r.ok) return fail(i, r);
    const text = r.logs.map((l) => `\`${String(l.at).slice(5, 16)}\` **${l.actor}** · ${l.summary}`.slice(0, 220)).join('\n');
    return i.editReply({ embeds: [new EmbedBuilder().setColor(BLUE).setTitle('🗒️ Derniers évènements').setDescription(text.slice(0, 4000) || 'Aucun évènement.')] });
  },
  async annonce(i) {
    if (!isStaff(i)) return i.editReply(DENIED.content);
    const title = i.options.getString('titre'), body = i.options.getString('texte'), ping = i.options.getBoolean('ping') ?? false;
    const r = await site({ action: 'annonce_add', title, body, by: i.user.displayName });
    if (!r.ok) return fail(i, r);
    const ch = await postAnnonce(i.guild, { title, body, by: i.user.displayName, ping }).catch(() => false);
    return i.editReply(ch ? `✅ Annonce publiée sur le site et dans <#${ch.id}>.` : "✅ Annonce publiée sur le site. ⚠️ Aucun salon d'annonces réglé : utilise /config salon annonces.");
  },
};

export async function interaction(i) {
  if (i.isAutocomplete()) {
    const f = i.options.getFocused(true);
    if (f.name !== 'bateau') return false;
    await i.respond(suggest(i.commandName === 'location' ? catalogue.locs : catalogue.boats, f.value));
    return true;
  }
  if (!i.isChatInputCommand() || !handlers[i.commandName]) return false;
  await i.deferReply({ flags: EPH });
  await handlers[i.commandName](i);
  return true;
}

/** Tâches de fond : fermeture auto du service (6 h), rappels de convocation (1 h avant), rafraîchissement du catalogue. */
export function start() {
  const safe = (fn) => async () => { try { await fn(); } catch (err) { console.error('Tâche de fond :', err.message); } };
  const sweep = safe(async () => {
    const r = await site({ action: 'service_sweep' });
    if (r.ok) for (const c of r.closed) await postService(guild(), c.discord_id, false, c.ms, true);
  });
  const reminders = safe(async () => {
    const r = await site({ action: 'convoc_due' });
    if (!r.ok) return;
    for (const d of r.due) {
      const e = new EmbedBuilder().setColor(0xB3261E).setTitle('⏰ Rappel : convocation dans moins d’1 heure')
        .setDescription(`${d.convoc || 'Convocation'}\n\n**Ta présence est obligatoire.** Une absence entraîne un licenciement.`).setTimestamp();
      if (!(await dm(d.discord_id, { embeds: [e] }))) {
        const ch = await chan(guild(), 'sanctions');
        await ch?.send({ content: `⏰ <@${d.discord_id}> : convocation dans moins d'1 h (${d.convoc}). Tes messages privés sont fermés.`, allowedMentions: { users: [d.discord_id] } }).catch(() => {});
      }
    }
  });
  setInterval(sweep, 5 * 60e3); setInterval(reminders, 60e3); setInterval(safe(refreshCatalogue), 5 * 60e3);
  sweep(); reminders();
}
