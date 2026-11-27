// Bot Docktease : casiers automatiques, fiches à valider, /virer et commandes de secours.
import http from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import {
  Client, GatewayIntentBits, ChannelType, PermissionFlagsBits as P, EmbedBuilder, ActionRowBuilder, ButtonBuilder,
  ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, SlashCommandBuilder, MessageFlags, Partials,
} from 'discord.js';
import * as lib from './lib.js';
import * as mSite from './m-site.js';
import * as mMod from './m-mod.js';
import * as mReports from './m-reports.js';
import * as mEmbed from './m-embed.js';
const MODS = [mSite, mMod, mReports, mEmbed];   // chaque module apporte ses commandes et ses gestionnaires

const need = (k) => { const v = process.env[k]; if (!v) { console.error(`Variable manquante : ${k}`); process.exit(1); } return v; };
const TOKEN = need('DISCORD_TOKEN').trim().replace(/^["']|["']$/g, '').replace(/^Bot\s+/i, ''), GUILD_ID = need('GUILD_ID'), CATEGORY_ID = need('CATEGORY_ID');
const EMPLOYEE_ROLE = need('EMPLOYEE_ROLE_ID'), STAFF_ROLE = need('STAFF_ROLE_ID'), API_KEY = need('BOT_API_KEY');
const SITE_URL = need('SITE_URL').replace(/\/+$/, '');
const PORT = Number(process.env.PORT || 3000);
const GRADES = ['Patron', 'Co-patron', 'Ressources Humaines', 'Manager', 'Mécanicien Naval', 'Vendeur confirmé', 'Vendeur en test'];
const norm = (s) => String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');

const MC = process.env.MESSAGE_CONTENT === '1';   // lecture du contenu des messages (logs de messages supprimés / modifiés) : option « Message Content Intent » du portail
const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildVoiceStates, GatewayIntentBits.GuildMessages, ...(MC ? [GatewayIntentBits.MessageContent] : [])],
  partials: [Partials.Message, Partials.Channel],
});
lib.state.client = client;
mMod.setup(client);
const guild = () => client.guilds.cache.get(GUILD_ID);
const EPH = MessageFlags.Ephemeral;

// ---------- Site ----------
async function site(body) {
  try {
    const r = await fetch(SITE_URL + '/api-bot', { method: 'POST', signal: AbortSignal.timeout(12000),
      headers: { 'Content-Type': 'application/json', 'x-api-key': API_KEY }, body: JSON.stringify(body) });
    return await r.json().catch(() => ({ ok: false, error: 'Réponse illisible (HTTP ' + r.status + ')' }));
  } catch (err) { return { ok: false, error: 'Site injoignable : ' + err.message }; }
}
const siteErr = (res) => ({ not_found: "cette personne n'a pas encore de compte sur le site (elle ne s'est jamais connectée)",
  not_pending: `la fiche n'est pas en attente (statut : ${res.status || '?'})`, owner: 'compte propriétaire protégé' }[res.error] ?? res.error);

async function alertStaff(msg) {
  console.error(msg);
  const ch = await lib.chan(guild(), 'logs');
  ch?.send({ content: msg.slice(0, 1900), allowedMentions: { parse: [] } }).catch(() => {});
}

// ---------- Casiers (aucune base de données : le salon porte l'ID du membre dans son sujet) ----------
const topicOf = (id) => `casier:${id}`;
async function findCasier(g, id) {
  const all = await g.channels.fetch();
  return all.find((c) => c && c.parentId === CATEGORY_ID && c.topic === topicOf(id)) ?? null;
}
const slug = (s) => 'casier-' + (String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'employe').slice(0, 80);

async function ensureWebhook(ch, force = false) {
  const hooks = await ch.fetchWebhooks();
  let hook = hooks.find((h) => h.owner?.id === client.user.id && h.name === 'Docktease');
  if (hook && force) { await hook.delete('Recréation du webhook'); hook = null; }
  hook ??= await ch.createWebhook({ name: 'Docktease' });
  const res = await site({ action: 'casier', discord_id: ch.topic.slice(7), webhook_url: hook.url });
  if (!res.ok) await alertStaff(`⚠️ Webhook créé dans <#${ch.id}> mais le site ne l'a pas enregistré : ${res.error}`);
  return hook;
}

const inflight = new Map();
function ensureCasier(member) {
  if (!inflight.has(member.id)) inflight.set(member.id, createCasier(member).finally(() => inflight.delete(member.id)));
  return inflight.get(member.id);
}
async function createCasier(member) {
  const g = member.guild;
  let channel = await findCasier(g, member.id), created = false;
  if (!channel) {
    channel = await g.channels.create({
      name: slug(member.displayName), type: ChannelType.GuildText, parent: CATEGORY_ID, topic: topicOf(member.id),
      reason: 'Nouvel employé',
      permissionOverwrites: [
        { id: g.id, deny: [P.ViewChannel] },
        { id: member.id, allow: [P.ViewChannel, P.ReadMessageHistory, P.SendMessages, P.AttachFiles] },
        { id: STAFF_ROLE, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory] },
        { id: client.user.id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.EmbedLinks, P.ManageWebhooks, P.ManageChannels] },
      ],
    });
    created = true;
  }
  if (!created) {   // casiers existants : l'employé doit pouvoir y écrire
    const ow = channel.permissionOverwrites.cache.get(member.id);
    if (!ow || !ow.allow.has(P.SendMessages) || ow.deny.has(P.SendMessages)) {
      await channel.permissionOverwrites.edit(member.id, { ViewChannel: true, ReadMessageHistory: true, SendMessages: true, AddReactions: null, AttachFiles: true }).catch((err) => console.error('Droits casier :', err.message));
    }
  }
  await ensureWebhook(channel);
  if (created) {
    await channel.send({ content: `👋 Bienvenue <@${member.id}> ! Voici ton casier : tes ventes et locations s'y afficheront.\n\n` +
      `➡️ **Première étape** : connecte-toi sur le site avec Discord et remplis ta fiche :\n${SITE_URL}\n\n` +
      `Dès que ta fiche sera envoyée, la direction pourra la valider ici.`, allowedMentions: { users: [member.id] } });
  }
  return { channel, created };
}

// ---------- Fiche dans le casier ----------
const frDate = (d) => (/^(\d{4})-(\d{2})-(\d{2})$/.exec(d ?? '') ? d.split('-').reverse().join('/') : d || '—');
const btn = (id, label, style) => new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);

const frDT = (d) => (/^(\d{4})-(\d{2})-(\d{2})/.exec(d ?? '') ? d.slice(0, 10).split('-').reverse().join('/') : '');
const STATUS = { pending: ['En attente', 0xE6A100], approved: ['Validée', 0x137A4B], refused: ['Refusée', 0xB3261E], fired: ['Viré', 0x5B6E80] };

async function postFiche(member, p, status = 'pending', extra = {}) {
  const { channel } = await ensureCasier(member);
  const pending = status === 'pending';
  const [label, color] = STATUS[status] ?? ['Statut inconnu', 0x5B6E80];
  const embed = new EmbedBuilder().setColor(color)
    .setTitle(pending ? '📋 Nouvelle fiche à valider' : `📋 Fiche · ${label}`)
    .setDescription(`Fiche de <@${member.id}> sur le site.`)
    .addFields(
      { name: 'Nom', value: `${p.prenom ?? ''} ${p.nom ?? ''}`.trim() || '—', inline: true },
      { name: 'Naissance', value: frDate(p.naissance), inline: true },
      { name: 'Statut', value: label, inline: true });
  if (p.submitted_at) embed.addFields({ name: 'Envoyée le', value: frDT(p.submitted_at) || '—', inline: true });
  if (extra.refusal) embed.addFields({ name: 'Motif du refus', value: String(extra.refusal).slice(0, 200) });
  embed.addFields({ name: 'Pièces (identité, permis)', value: `[Ouvrir la fiche sur le site](${SITE_URL}/fiches)` });
  const msg = { embeds: [embed] };
  if (pending) {
    msg.content = `<@&${STAFF_ROLE}>`;
    msg.allowedMentions = { roles: [STAFF_ROLE] };
    msg.components = [new ActionRowBuilder().addComponents(
      btn(`fiche:approve:${member.id}`, 'Accepter', ButtonStyle.Success),
      btn(`fiche:refuse:${member.id}`, 'Refuser', ButtonStyle.Secondary),
      btn(`fiche:fire:${member.id}`, 'Virer', ButtonStyle.Danger))];
  }
  await channel.send(msg);
  return channel;
}

/** Envoie dans chaque casier la fiche déjà créée sur le site (sans doublon si relancé). */
async function hasFiche(channel) {
  const msgs = await channel.messages.fetch({ limit: 50 });
  return msgs.some((m) => m.author.id === client.user.id && m.embeds.some((e) => e.title?.startsWith('📋')));
}
async function syncFiches(g) {
  const res = await site({ action: 'list' });
  if (!res.ok) return `⚠️ Site : ${siteErr(res)}.`;
  const members = await g.members.fetch();
  let posted = 0, already = 0, absent = 0, noRole = 0, failed = 0;
  for (const f of res.fiches) {
    const m = members.get(f.discord_id);
    if (!m) { absent++; continue; }
    if (!m.roles.cache.has(EMPLOYEE_ROLE)) { noRole++; continue; }
    try {
      const { channel } = await ensureCasier(m);
      if (await hasFiche(channel)) { already++; continue; }
      await postFiche(m, f.profile, f.status, { refusal: f.refusal });
      posted++;
    } catch (err) { failed++; console.error(err); }
  }
  return `✅ **${posted}** fiche(s) envoyée(s) dans les casiers sur ${res.fiches.length}.\n` +
    (already ? `• ${already} déjà présente(s) dans leur casier\n` : '') +
    (noRole ? `• ${noRole} ignorée(s) : plus le rôle employé\n` : '') +
    (absent ? `• ${absent} ignorée(s) : plus sur le serveur\n` : '') +
    (failed ? `• ⚠️ ${failed} erreur(s), voir les logs du bot\n` : '');
}

// ---------- Grades : le rôle Discord de l'employé devient son grade sur le site ----------
function gradeOf(member) {
  const names = member.roles.cache.filter((r) => r.id !== member.guild.id).map((r) => norm(r.name));
  return GRADES.find((g) => names.includes(norm(g))) ?? (names.includes('vendeur') ? 'Vendeur confirmé' : null);
}
async function syncMemberGrade(member) {
  const grade = gradeOf(member);
  if (!grade) return null;
  const res = await site({ action: 'set_grade', discord_id: member.id, grade, by: 'Rôle Discord' });
  return res.ok ? grade : null;
}
async function syncAllGrades(g) {
  const res = await site({ action: 'list' });
  if (!res.ok) return;
  const members = await g.members.fetch();
  let n = 0;
  for (const f of res.fiches) {
    if (f.status !== 'approved') continue;
    const m = members.get(f.discord_id), grade = m && gradeOf(m);
    if (!grade || grade === f.title) continue;
    const r = await site({ action: 'set_grade', discord_id: f.discord_id, grade, by: 'Rôle Discord' });
    if (r.ok && r.changed) n++;
  }
  if (n) console.log(`Grades synchronisés avec le site : ${n}`);
}

// ---------- Virer ----------
async function doFire(g, did, by) {
  const res = await site({ action: 'fire', discord_id: did, by });
  const member = await g.members.fetch(did).catch(() => null);
  if (member) await member.roles.remove(EMPLOYEE_ROLE, `Viré par ${by}`).catch(() => {});
  const ch = await findCasier(g, did);
  if (ch) {
    await ch.permissionOverwrites.edit(did, { ViewChannel: false }).catch(() => {});
    if (!ch.name.startsWith('vire-')) await ch.setName(('vire-' + ch.name).slice(0, 100)).catch(() => {});
    await ch.send(`🚪 Employé viré par **${by}**. Accès au site retiré, casier verrouillé.`).catch(() => {});
  }
  return [res.ok ? '✅ Accès au site retiré.' : `⚠️ Site : ${siteErr(res)}.`,
    member ? '✅ Rôle employé retiré.' : '⚠️ Membre introuvable sur le serveur.',
    ch ? '✅ Casier verrouillé.' : 'ℹ️ Pas de casier trouvé.'].join('\n');
}

// ---------- Droits ----------
const isStaff = (i) => i.member.roles.cache.has(STAFF_ROLE) || i.memberPermissions.has(P.Administrator);
const finish = (i, embed, text) => i.editReply({ embeds: [EmbedBuilder.from(i.message.embeds[0]).setColor(embed).setFooter({ text })], components: [] });

// ---------- Boutons ----------
async function onButton(i) {
  if (!isStaff(i)) return i.reply({ content: "⛔ Réservé à la direction.", flags: EPH });
  const [, action, did] = i.customId.split(':');
  const by = i.user.displayName;

  if (action === 'refuse') {
    return i.showModal(new ModalBuilder().setCustomId(`refuse:${did}`).setTitle('Refuser la fiche').addComponents(
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('reason').setLabel('Motif (visible par l’employé)')
        .setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(200))));
  }
  if (action === 'fire') {
    return i.reply({ flags: EPH, content: `Virer <@${did}> ? Il perdra l'accès au site et le rôle employé.`, allowedMentions: { parse: [] },
      components: [new ActionRowBuilder().addComponents(btn(`firego:${did}`, 'Oui, virer', ButtonStyle.Danger))] });
  }
  await i.deferUpdate();
  const res = await site({ action: 'approve', discord_id: did, by });
  if (!res.ok) return i.followUp({ content: `⚠️ Impossible : ${siteErr(res)}.`, flags: EPH });
  await finish(i, 0x137A4B, `✅ Acceptée par ${by}`);
  const m = await i.guild.members.fetch(did).catch(() => null);
  const grade = m ? await syncMemberGrade(m) : null;
  await i.channel.send({ content: `✅ <@${did}> ta fiche a été **validée** ! Tu peux maintenant utiliser le site.` + (grade ? `\nGrade attribué d'après ton rôle Discord : **${grade}**.` : '\n⚠️ Aucun rôle de grade trouvé sur Discord : la direction doit te donner ton grade.'), allowedMentions: { users: [did] } });
}
async function onFireConfirm(i) {
  if (!isStaff(i)) return i.reply({ content: '⛔ Réservé à la direction.', flags: EPH });
  await i.deferUpdate();
  const out = await doFire(i.guild, i.customId.split(':')[1], i.user.displayName);
  await i.editReply({ content: out, components: [] });
}
async function onRefuse(i) {
  if (!isStaff(i)) return i.reply({ content: '⛔ Réservé à la direction.', flags: EPH });
  const did = i.customId.split(':')[1], reason = i.fields.getTextInputValue('reason'), by = i.user.displayName;
  await i.deferUpdate();
  const res = await site({ action: 'refuse', discord_id: did, reason, by });
  if (!res.ok) return i.followUp({ content: `⚠️ Impossible : ${siteErr(res)}.`, flags: EPH });
  await finish(i, 0xB3261E, `❌ Refusée par ${by}` + (reason ? ` : ${reason}` : ''));
  await i.channel.send({ content: `❌ <@${did}> ta fiche a été **refusée**${reason ? ' : ' + reason : ''}. Corrige-la sur le site et renvoie-la.`, allowedMentions: { users: [did] } });
}

// ---------- Commandes ----------
const commands = [
  new SlashCommandBuilder().setName('virer').setDescription("Vire un employé (accès au site retiré, rôle retiré, casier verrouillé)")
    .addUserOption((o) => o.setName('membre').setDescription("L'employé à virer").setRequired(true)),
  new SlashCommandBuilder().setName('casier').setDescription('Commandes de secours des casiers')
    .addSubcommand((s) => s.setName('creer').setDescription('Crée (ou retrouve) le casier d’un membre')
      .addUserOption((o) => o.setName('membre').setDescription('Le membre').setRequired(true)))
    .addSubcommand((s) => s.setName('reparer').setDescription('Recrée le webhook du casier et le réenregistre sur le site')
      .addUserOption((o) => o.setName('membre').setDescription('Le membre').setRequired(true)))
    .addSubcommand((s) => s.setName('fiche').setDescription('Reposte la fiche à valider dans le casier')
      .addUserOption((o) => o.setName('membre').setDescription('Le membre').setRequired(true)))
    .addSubcommand((s) => s.setName('sync').setDescription('Crée les casiers manquants pour tous les employés'))
    .addSubcommand((s) => s.setName('fiches').setDescription('Envoie dans les casiers toutes les fiches déjà créées sur le site')),
  new SlashCommandBuilder().setName('sanction').setDescription('Sanctionne un employé (avertissement, blâme ou convocation)')
    .addStringOption((o) => o.setName('type').setDescription('Type de sanction').setRequired(true)
      .addChoices({ name: 'Avertissement', value: 'Avertissement' }, { name: 'Blâme', value: 'Blâme' }, { name: 'Convocation', value: 'Convocation' }))
    .addUserOption((o) => o.setName('membre').setDescription("L'employé sanctionné").setRequired(true))
    .addStringOption((o) => o.setName('motif').setDescription('Motif de la sanction').setRequired(true).setMaxLength(500))
    .addStringOption((o) => o.setName('date').setDescription('Convocation : date (JJ/MM/AAAA ou « demain »)').setMaxLength(30))
    .addStringOption((o) => o.setName('heure').setDescription('Convocation : heure (ex. 21h30)').setMaxLength(10))
    .addStringOption((o) => o.setName('lieu').setDescription('Convocation : lieu').setMaxLength(80)),
  new SlashCommandBuilder().setName('avis').setDescription('Donne ton avis')
    .addIntegerOption((o) => o.setName('note').setDescription('Note de 1 à 5').setRequired(true).setMinValue(1).setMaxValue(5))
    .addStringOption((o) => o.setName('message').setDescription('Ton avis').setRequired(true).setMaxLength(1000))
    .addUserOption((o) => o.setName('employe').setDescription("L'employé concerné (facultatif)")),
  new SlashCommandBuilder().setName('rc').setDescription('Annonce l’ouverture ou la fermeture des recrutements')
    .addSubcommand((s) => s.setName('on').setDescription('Recrutements ouverts (RC ON)')
      .addStringOption((o) => o.setName('details').setDescription('Infos facultatives (conditions, comment postuler…)').setMaxLength(800)))
    .addSubcommand((s) => s.setName('off').setDescription('Recrutements fermés (RC OFF)')
      .addStringOption((o) => o.setName('details').setDescription('Infos facultatives (motif, date de réouverture…)').setMaxLength(800))),
  new SlashCommandBuilder().setName('check').setDescription('Vérifications')
    .addSubcommand((s) => s.setName('abs').setDescription('Absences en cours et à venir')),
  new SlashCommandBuilder().setName('ventes').setDescription('Statistiques de ventes')
    .addSubcommand((s) => s.setName('total').setDescription('Total des ventes de chaque employé (semaine en cours par défaut)')
      .addIntegerOption((o) => o.setName('semaine').setDescription('Quelle semaine ? Choisis dans la liste (cette semaine par défaut)').setAutocomplete(true))
      .addStringOption((o) => o.setName('salon').setDescription('ID du salon où publier (sinon, visible par toi seul)').setMaxLength(25))),
].map((c) => c.setDefaultMemberPermissions(null).toJSON());

// ---------- Sanctions, avis, service, absences, ventes ----------
const SANCTION = {
  'Avertissement': { color: 0xE6A100, icon: '⚠️', terms: "Cet avertissement est inscrit à ton dossier. En cas de récidive, une sanction plus lourde pourra être prise (blâme, convocation, voire licenciement)." },
  'Blâme': { color: 0xD9541E, icon: '🟧', terms: "Ce blâme est inscrit à ton dossier. Toute nouvelle faute entraînera une convocation et pourra mener à ton licenciement." },
  'Convocation': { color: 0xB3261E, icon: '📨', terms: "Ta présence à cette convocation est **obligatoire**. **Si tu ne te présentes pas à la convocation, tu seras licencié(e).**" },
};
async function cmdSanction(i) {
  const type = i.options.getString('type'), user = i.options.getUser('membre'), reason = i.options.getString('motif');
  const lieu = i.options.getString('lieu');
  let convoc = '', convocAt = '';
  if (type === 'Convocation') {
    const d = lib.parseDate(i.options.getString('date')), h = lib.parseTime(i.options.getString('heure'));
    if (!d || !h) return i.editReply('⚠️ Pour une convocation, indique la **date** (ex. 28/11/2026 ou « demain ») et l’**heure** (ex. 21h30) : un rappel part 1 h avant.');
    convocAt = `${d} ${h}`;
    convoc = `${lib.frDate(d)} à ${h.replace(':', 'h')}` + (lieu ? ` · ${lieu}` : '');
  }
  const by = i.user.displayName, cfg = SANCTION[type];
  const ch = await lib.chan(i.guild, 'sanctions');
  if (!ch) return i.editReply('⚠️ Salon des sanctions introuvable : règle-le avec /config salon sanctions.');
  const res = await site({ action: 'sanction', discord_id: user.id, type, reason, convoc, convoc_at: convocAt, by });
  const embed = new EmbedBuilder().setColor(cfg.color).setTitle(`${cfg.icon} ${type}`)
    .setDescription(`Employé concerné : <@${user.id}>`).addFields({ name: 'Motif', value: reason });
  if (convoc) embed.addFields({ name: 'Convocation', value: convoc });
  embed.addFields({ name: 'À savoir', value: cfg.terms }).setFooter({ text: `Prononcé par ${by}` }).setTimestamp();
  await ch.send({ content: `<@${user.id}>`, embeds: [embed], allowedMentions: { users: [user.id] } });
  return i.editReply(`✅ ${type} publié(e) dans <#${ch.id}>. ` + (res.ok ? 'Elle apparaît dans sa fiche sur le site.' : `⚠️ Non enregistrée sur sa fiche : ${siteErr(res)}.`));
}
async function cmdAvis(i) {
  const note = i.options.getInteger('note'), msg = i.options.getString('message'), emp = i.options.getUser('employe');
  const embed = new EmbedBuilder().setColor(0xE6A100).setTitle('⭐ Nouvel avis')
    .setDescription(`${'⭐'.repeat(note)}${'☆'.repeat(5 - note)}  **${note}/5**\n\n${msg}`)
    .setFooter({ text: `Avis de ${i.user.displayName}` }).setTimestamp();
  if (emp) embed.addFields({ name: 'Employé concerné', value: `<@${emp.id}>` });
  const ch = (await lib.chan(i.guild, 'avis')) || i.channel;
  await ch.send({ embeds: [embed], allowedMentions: { parse: [] } });
  return i.editReply('✅ Merci pour ton avis !');
}
async function cmdRc(i) {
  const on = i.options.getSubcommand() === 'on', details = i.options.getString('details');
  const embed = new EmbedBuilder().setColor(on ? 0x137A4B : 0xB3261E)
    .setTitle(on ? '🟢 RC ON · Recrutements ouverts' : '🔴 RC OFF · Recrutements fermés')
    .setDescription(on
      ? "Les recrutements de **Docktease** sont **ouverts** ! Tu veux rejoindre l'équipe ? Fais ta demande auprès de la direction."
      : "Les recrutements de **Docktease** sont **fermés** pour le moment. Merci de ne pas envoyer de candidature : la prochaine ouverture sera annoncée ici.")
    .setFooter({ text: `Annoncé par ${i.user.displayName}` }).setTimestamp();
  if (details) embed.addFields({ name: 'Informations', value: details });
  const ch = (await lib.chan(i.guild, 'rc')) || i.channel;
  await ch.send({ content: '@everyone', embeds: [embed], allowedMentions: { parse: ['everyone'] } });
  return i.editReply(on ? '✅ RC ON publié : recrutements ouverts.' : '✅ RC OFF publié : recrutements fermés.');
}
async function cmdCheckAbs(i) {
  const res = await site({ action: 'absences' });
  if (!res.ok) return i.editReply(`⚠️ Site : ${siteErr(res)}.`);
  const fmt = (a) => `• **${a.employe || '—'}**${a.discord_id ? ` (<@${a.discord_id}>)` : ''} · ${a.type} · ${frDate(a.du)} → ${frDate(a.au || a.du)}${a.statut === 'En attente' ? ' · ⏳ en attente' : ''}`;
  const embed = new EmbedBuilder().setColor(0x2F6FDE).setTitle(`🗓️ Absences · ${frDate(res.today)}`).addFields(
    { name: `En cours (${res.current.length})`, value: res.current.map(fmt).join('\n').slice(0, 1000) || "Personne n'est absent aujourd'hui." },
    { name: `À venir (${res.upcoming.length})`, value: res.upcoming.map(fmt).join('\n').slice(0, 1000) || 'Aucune absence prévue.' })
    .setFooter({ text: 'Données du site · onglet Absences' });
  return i.editReply({ embeds: [embed] });
}
/** Liste des semaines proposées par /ventes total (du lundi au dimanche, heure de Paris). */
function weekChoices(query) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
  const add = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const monday = add(today, -((new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7));
  const short = (d) => d.slice(8, 10) + '/' + d.slice(5, 7);
  const all = Array.from({ length: 25 }, (_, n) => {
    const start = add(monday, -7 * n), when = n === 0 ? 'Cette semaine' : n === 1 ? 'Semaine dernière' : `Il y a ${n} semaines`;
    return { name: `${when} · ${short(start)} → ${short(add(start, 6))}`, value: n };
  });
  const q = String(query ?? '').trim().toLowerCase();
  return (q ? all.filter((c) => c.name.toLowerCase().includes(q) || String(c.value) === q) : all).slice(0, 25);
}

async function cmdVentes(i) {
  const week = Math.max(0, Math.min(104, i.options.getInteger('semaine') ?? 0)), salonId = (i.options.getString('salon') ?? '').trim();
  let target = null;
  if (salonId) {
    if (!/^\d{5,25}$/.test(salonId)) return i.editReply("⚠️ L'ID du salon doit être un nombre (clic droit sur le salon › Copier l'identifiant).");
    target = await i.guild.channels.fetch(salonId).catch(() => null);
    if (!target?.isTextBased?.()) return i.editReply('⚠️ Salon introuvable, ou je ne peux pas y écrire.');
  }
  const res = await site({ action: 'ventes_total', week });
  if (!res.ok) return i.editReply(`⚠️ Site : ${siteErr(res)}.`);
  const money = (n) => new Intl.NumberFormat('fr-FR').format(n) + ' $';
  const t = res.totals, label = `${frDate(res.start)} → ${frDate(res.end)}`;
  const lines = res.employees.map((x, n) => {
    const nom = `${x.prenom} ${x.nom}`.trim() || x.name;
    return `**${n + 1}.** ${nom} (\`${x.discord_id}\`) · [Fiche](${SITE_URL}/fiches#${x.uid}) · **${x.ventes}** vente(s)` +
      (x.vendues ? ` (${x.vendues} vendue(s) · **${money(x.marge)}** ajoutés)` : '') + (x.factures ? ` · 🧾 ${x.factures} facture(s) ${money(x.factures_total)}` : '');
  });
  const chunks = []; let cur = '';
  for (const l of lines) { if (cur.length + l.length > 3500) { chunks.push(cur); cur = ''; } cur += l + '\n'; }
  chunks.push(cur || 'Aucun employé avec un compte sur le site.');
  const embeds = chunks.map((c, n) => {
    const em = new EmbedBuilder().setColor(0x2F6FDE).setDescription(c);
    if (n === 0) em.setTitle(`📊 Ventes · semaine du ${label}`);
    if (n === chunks.length - 1) em.setFooter({ text: `${t.ventes} vente(s) · ${money(t.marge)} ajoutés à l'entreprise · factures ${money(t.factures_total)}` });
    return em;
  });
  if (target) {
    for (const em of embeds) await target.send({ embeds: [em], allowedMentions: { parse: [] } });
    return i.editReply(`✅ Ventes de la semaine du ${label} publiées dans <#${target.id}>.`);
  }
  await i.editReply({ embeds: [embeds[0]] });
  for (const em of embeds.slice(1)) await i.followUp({ embeds: [em], flags: EPH });
}

async function onCommand(i) {
  if (i.commandName !== 'avis' && !isStaff(i)) return i.reply({ content: '⛔ Réservé à la direction.', flags: EPH });
  await i.deferReply({ flags: EPH });
  const g = i.guild;
  if (i.commandName === 'sanction') return cmdSanction(i);
  if (i.commandName === 'avis') return cmdAvis(i);
  if (i.commandName === 'rc') return cmdRc(i);
  if (i.commandName === 'check') return cmdCheckAbs(i);
  if (i.commandName === 'ventes') return cmdVentes(i);

  if (i.commandName === 'virer') {
    const u = i.options.getUser('membre');
    return i.editReply({ content: `**${u.displayName}**\n` + await doFire(g, u.id, i.user.displayName) });
  }
  const sub = i.options.getSubcommand();
  if (sub === 'sync') {
    const members = (await g.members.fetch()).filter((m) => !m.user.bot && m.roles.cache.has(EMPLOYEE_ROLE));
    let made = 0, fail = 0;
    for (const m of members.values()) {
      try { if ((await ensureCasier(m)).created) made++; } catch (err) { fail++; console.error(err); }
    }
    return i.editReply(`✅ ${members.size} employé(s) vérifié(s) : ${made} casier(s) créé(s)` + (fail ? `, ${fail} erreur(s) (voir les logs du bot).` : '.'));
  }
  if (sub === 'fiches') return i.editReply(await syncFiches(g));
  const member = await g.members.fetch(i.options.getUser('membre').id).catch(() => null);
  if (!member) return i.editReply("⚠️ Ce membre n'est pas sur le serveur.");

  if (sub === 'creer') {
    const { channel, created } = await ensureCasier(member);
    return i.editReply(`${created ? '✅ Casier créé' : 'ℹ️ Le casier existait déjà'} : <#${channel.id}>`);
  }
  if (sub === 'reparer') {
    const { channel } = await ensureCasier(member);
    await ensureWebhook(channel, true);
    return i.editReply(`✅ Webhook recréé et réenregistré : <#${channel.id}>`);
  }
  if (sub === 'fiche') {
    const info = await site({ action: 'info', discord_id: member.id });
    if (!info.ok) return i.editReply(`⚠️ ${siteErr(info)}.`);
    if (info.status !== 'pending' || !info.profile) return i.editReply(`ℹ️ Pas de fiche en attente (statut : ${info.status}).`);
    const ch = await postFiche(member, info.profile);
    return i.editReply(`✅ Fiche postée dans <#${ch.id}>`);
  }
}

// ---------- Évènements Discord ----------
client.on('guildMemberUpdate', async (oldM, newM) => {
  if (newM.guild.id !== GUILD_ID || newM.user.bot || !newM.roles.cache.has(EMPLOYEE_ROLE)) return;
  if (!oldM.partial && oldM.roles.cache.has(EMPLOYEE_ROLE)) return;   // il avait déjà le rôle
  try { await ensureCasier(newM); }
  catch (err) { await alertStaff(`⚠️ Casier non créé pour <@${newM.id}> (${err.message}). Utilisez /casier creer.`); }
});

client.on('voiceStateUpdate', async (oldS, newS) => {
  if (!newS.channelId || newS.channelId === oldS.channelId || newS.guild.id !== GUILD_ID) return;
  const m = newS.member;
  if (!m || m.user.bot || m.roles.cache.has(EMPLOYEE_ROLE)) return;   // les employés ne deviennent pas clients
  const radioId = lib.chanId('radio'), isRadio = radioId ? newS.channelId === radioId : norm(newS.channel?.name ?? '').includes('radio');
  if (!isRadio) return;
  const role = lib.chanId('client_role') ? newS.guild.roles.cache.get(lib.chanId('client_role')) : newS.guild.roles.cache.find((r) => norm(r.name) === 'client');
  if (!role || m.roles.cache.has(role.id)) return;
  await m.roles.add(role, 'A rejoint la radio').catch((err) => console.error('Rôle Client :', err.message));
});

client.on('guildMemberUpdate', async (oldM, newM) => {   // un rôle de grade change : on met à jour le site
  if (newM.guild.id !== GUILD_ID || newM.user.bot) return;
  if (!oldM.partial && oldM.roles.cache.size === newM.roles.cache.size && oldM.roles.cache.every((_, id) => newM.roles.cache.has(id))) return;
  await syncMemberGrade(newM).catch((err) => console.error('Synchro grade :', err.message));
});

client.on('guildMemberAdd', async (m) => {
  if (m.guild.id !== GUILD_ID || m.user.bot) return;
  const ch = (await lib.chan(m.guild, 'bienvenue'))
    ?? m.guild.channels.cache.find((c) => c.type === ChannelType.GuildText && /bienvenue/i.test(c.name.normalize('NFKD')));
  if (!ch) return;
  const embed = new EmbedBuilder().setColor(0x2F6FDE).setTitle('👋 Bienvenue sur Docktease !')
    .setDescription(`Bienvenue <@${m.id}>, tu es notre **${m.guild.memberCount}e** membre !\n\n` +
      `Prends le temps de lire le règlement. Si tu rejoins l'équipe, ton casier personnel sera créé automatiquement dès que tu recevras le rôle employé, puis tu pourras remplir ta fiche sur le site.`)
    .setThumbnail(m.user.displayAvatarURL()).setTimestamp();
  await ch.send({ content: `<@${m.id}>`, embeds: [embed], allowedMentions: { users: [m.id] } }).catch((err) => console.error('Bienvenue :', err.message));
});

client.on('interactionCreate', async (i) => {
  try {
    for (const m of MODS) if (await m.interaction(i)) return;
    if (i.isAutocomplete()) { if (i.commandName === 'ventes') await i.respond(weekChoices(i.options.getFocused())); }
    else if (i.isChatInputCommand()) await onCommand(i);
    else if (i.isButton() && i.customId.startsWith('fiche:')) await onButton(i);
    else if (i.isButton() && i.customId.startsWith('firego:')) await onFireConfirm(i);
    else if (i.isModalSubmit() && i.customId.startsWith('refuse:')) await onRefuse(i);
  } catch (err) {
    console.error(err);
    const msg = { content: `⚠️ Erreur : ${err.message}`, flags: EPH };
    (i.deferred || i.replied ? i.followUp(msg) : i.reply(msg)).catch(() => {});
  }
});

client.once('clientReady', async () => {
  const g = guild();
  if (!g) { console.error('Le bot n’est pas dans ce serveur (GUILD_ID incorrect ?)'); process.exit(1); }
  try {
    await lib.loadConfig(); await lib.refreshCatalogue();
    const set = await g.commands.set([...commands, ...MODS.flatMap((m) => m.commands.map((c) => c.toJSON()))]);
    console.log('Commandes enregistrées : ' + [...set.values()].map((c) => '/' + c.name).join(' '));
  } catch (err) {
    console.error('⚠️ Commandes NON enregistrées : ' + err.message, JSON.stringify(err.rawError?.errors ?? {}).slice(0, 800));
    await alertStaff('⚠️ Les commandes du bot n\'ont pas pu être enregistrées : ' + err.message);
  }
  const members = await g.members.fetch();
  let made = 0;   // rattrape les rôles donnés pendant que le bot était éteint
  for (const m of members.values()) {
    if (m.user.bot || !m.roles.cache.has(EMPLOYEE_ROLE)) continue;
    try { if ((await ensureCasier(m)).created) made++; } catch (err) { console.error(err); }
  }
  console.log(`Bot prêt : ${client.user.tag} · ${made} casier(s) rattrapé(s)`);
  await syncAllGrades(g).catch((err) => console.error('Synchro grades :', err.message));
  setInterval(() => syncAllGrades(guild()).catch((err) => console.error('Synchro grades :', err.message)), 10 * 60 * 1000);
  await mReports.lockReports(g);   // le salon des rapports n'est visible que par la direction
  mSite.start();                    // fermeture auto du service, rappels de convocation, catalogue
});

// ---------- Évènements envoyés par le site (service, annonces, blacklist) ----------
async function handleEvent(b) {
  const g = guild();
  if (b.type === 'service') await mSite.postService(g, String(b.discord_id ?? ''), !!b.on, b.ms ?? 0);
  else if (b.type === 'annonce') await mSite.postAnnonce(g, b);
  else if (b.type === 'blacklist') {
    const done = await mMod.banBlacklisted(g, String(b.discord_id), b.reason);
    await lib.logToChannel(new EmbedBuilder().setColor(0xB3261E).setTitle('🚫 Blacklist (depuis le site)').setTimestamp()
      .setDescription(`\`${b.discord_id}\` ajouté par ${b.by} : ${b.reason}\n${done ? 'Banni du serveur.' : 'Pas banni (absent du serveur ou permission manquante).'}`));
  }
}

// ---------- Petit serveur HTTP : le site y envoie les fiches ----------
const same = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
http.createServer(async (req, res) => {
  const out = (code, o) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (req.method === 'GET') return out(200, { ok: true });
  if (req.method !== 'POST' || !['/fiche', '/sync', '/event'].includes(req.url)) return out(404, { ok: false });
  if (!same(String(req.headers['x-api-key'] ?? ''), API_KEY)) return out(401, { ok: false });
  try {
    const body = JSON.parse(Buffer.concat(await req.toArray()).toString() || '{}');
    if (req.url === '/event') { await handleEvent(body); return out(200, { ok: true }); }
    const member = await guild().members.fetch(String(body.discord_id)).catch(() => null);
    if (!member) return out(404, { ok: false, error: 'membre introuvable' });
    if (req.url === '/sync') await syncMemberGrade(member); else await postFiche(member, body.profile ?? {});
    out(200, { ok: true });
  } catch (err) { console.error(err); await alertStaff(`⚠️ Fiche non postée : ${err.message}`); out(500, { ok: false }); }
}).listen(PORT, () => console.log('Serveur HTTP du bot sur le port ' + PORT));

const tokenBotId = (() => { try { return Buffer.from(TOKEN.split('.')[0], 'base64').toString(); } catch { return '?'; } })();
console.log(`Token reçu : ${TOKEN.length} caractères, ${TOKEN.split('.').length} parties · il appartient au bot ID ${tokenBotId} (doit être égal à l'Application ID du portail Discord)`);
client.login(TOKEN).catch((err) => {
  console.error(`Connexion refusée par Discord : ${err.message}`);
  console.error("→ Portail Discord › onglet Bot (pas OAuth2) › Reset Token › Copy, puis recolle-le dans DISCORD_TOKEN sur Railway.");
  process.exit(1);
});
