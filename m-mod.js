// Modération (/ban /kick /timeout /unban /purge /warn /historique /bl), réglage des salons (/config) et logs automatiques.
import { SlashCommandBuilder, EmbedBuilder, ChannelType, PermissionFlagsBits as P } from 'discord.js';
import {
  EPH, site, siteErr, isStaff, DENIED, chan, chanId, cfg, CONFIG_KEYS, guild, state, GUILD_ID, MESSAGE_CONTENT, frDate, dm, logToChannel,
} from './lib.js';
import { lockReports } from './m-reports.js';

const RED = 0xB3261E, ORANGE = 0xD9541E, AMBER = 0xE6A100, GREEN = 0x137A4B, GREY = 0x5B6E80;
const reasonOpt = (o, req = true) => o.setName('motif').setDescription('Motif').setRequired(req).setMaxLength(400);
const userOpt = (o, desc = 'La personne') => o.setName('membre').setDescription(desc).setRequired(true);
const CHANNEL_KEYS = [['logs', 'Logs du bot'], ['sanctions', 'Sanctions'], ['rc', 'Recrutements (RC)'], ['avis', 'Avis'], ['bienvenue', 'Bienvenue'],
  ['rapports', 'Rapports'], ['radio', 'Radio (salon vocal)'], ['service', 'Prise de service'], ['annonces', 'Annonces']];

export const commands = [
  new SlashCommandBuilder().setName('ban').setDescription('Bannit un membre')
    .addUserOption((o) => userOpt(o)).addStringOption((o) => reasonOpt(o))
    .addIntegerOption((o) => o.setName('jours').setDescription('Supprimer ses messages des X derniers jours (0 à 7)').setMinValue(0).setMaxValue(7)),
  new SlashCommandBuilder().setName('kick').setDescription('Expulse un membre')
    .addUserOption((o) => userOpt(o)).addStringOption((o) => reasonOpt(o)),
  new SlashCommandBuilder().setName('timeout').setDescription('Réduit un membre au silence (ou lève la sanction)')
    .addUserOption((o) => userOpt(o))
    .addIntegerOption((o) => o.setName('duree').setDescription('Durée').setRequired(true).addChoices(
      { name: 'Lever le timeout', value: 0 }, { name: '10 minutes', value: 10 }, { name: '1 heure', value: 60 }, { name: '6 heures', value: 360 },
      { name: '1 jour', value: 1440 }, { name: '7 jours', value: 10080 }))
    .addStringOption((o) => reasonOpt(o, false)),
  new SlashCommandBuilder().setName('unban').setDescription('Lève un bannissement')
    .addStringOption((o) => o.setName('id').setDescription("ID Discord de la personne").setRequired(true).setMaxLength(25))
    .addStringOption((o) => reasonOpt(o, false)),
  new SlashCommandBuilder().setName('purge').setDescription('Supprime des messages du salon')
    .addIntegerOption((o) => o.setName('nombre').setDescription('Combien (1 à 100)').setRequired(true).setMinValue(1).setMaxValue(100))
    .addUserOption((o) => o.setName('membre').setDescription('Seulement les messages de cette personne')),
  new SlashCommandBuilder().setName('warn').setDescription('Avertit un membre (inscrit à son historique)')
    .addUserOption((o) => userOpt(o)).addStringOption((o) => reasonOpt(o)),
  new SlashCommandBuilder().setName('historique').setDescription("Historique de modération d'un membre")
    .addUserOption((o) => userOpt(o)),
  new SlashCommandBuilder().setName('bl').setDescription('Blacklist partagée avec le site (bannie automatiquement à l’arrivée)')
    .addSubcommand((s) => s.setName('ajouter').setDescription('Blacklister quelqu’un (ban + liste du site)')
      .addUserOption((o) => userOpt(o)).addStringOption((o) => reasonOpt(o)))
    .addSubcommand((s) => s.setName('retirer').setDescription('Retirer de la blacklist (et débannir)')
      .addStringOption((o) => o.setName('id').setDescription('ID Discord').setRequired(true).setMaxLength(25)))
    .addSubcommand((s) => s.setName('liste').setDescription('Voir la blacklist')),
  new SlashCommandBuilder().setName('config').setDescription('Règle les salons et rôles du bot')
    .addSubcommand((s) => s.setName('salon').setDescription('Choisir un salon pour une fonction')
      .addStringOption((o) => o.setName('fonction').setDescription('Fonction').setRequired(true).addChoices(...CHANNEL_KEYS.map(([value, name]) => ({ name, value }))))
      .addChannelOption((o) => o.setName('salon').setDescription('Le salon').setRequired(true)
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildVoice, ChannelType.GuildStageVoice)))
    .addSubcommand((s) => s.setName('client').setDescription('Rôle donné aux personnes qui rejoignent la radio')
      .addRoleOption((o) => o.setName('role').setDescription('Le rôle Client').setRequired(true)))
    .addSubcommand((s) => s.setName('voir').setDescription('Voir les réglages actuels')),
];

const caseEmbed = (type, color, target, mod, reason, extra) => {
  const e = new EmbedBuilder().setColor(color).setTitle(type).setTimestamp()
    .addFields({ name: 'Personne', value: `${target.tag ?? target.username ?? target.id} (<@${target.id}>)\n\`${target.id}\``, inline: true }, { name: 'Par', value: `<@${mod.id}>`, inline: true },
      { name: 'Motif', value: reason || 'Sans motif' });
  if (extra) e.addFields({ name: 'Détails', value: extra });
  return e;
};
async function record(i, type, target, reason) {
  const r = await site({ action: 'mod_case', type, target_id: target.id, target_name: target.displayName ?? target.username ?? target.id, mod_id: i.user.id, mod_name: i.user.displayName, reason });
  return r.ok ? r.n : null;
}
const protectedTarget = (i, user) => user.id === i.user.id ? 'Tu ne peux pas te sanctionner toi-même.' : user.bot ? 'Je ne sanctionne pas les bots.' : user.id === i.guild.ownerId ? 'Impossible : propriétaire du serveur.' : null;
const hierarchy = (i, m, flag) => (m && !m[flag] ? "⛔ Je ne peux pas le faire : cette personne a un rôle supérieur ou égal au mien (ou je n'ai pas la permission)." : null);

const handlers = {
  async ban(i) {
    const user = i.options.getUser('membre'), reason = i.options.getString('motif'), jours = i.options.getInteger('jours') ?? 0;
    const bad = protectedTarget(i, user); if (bad) return i.editReply('⚠️ ' + bad);
    const m = await i.guild.members.fetch(user.id).catch(() => null), h = hierarchy(i, m, 'bannable'); if (h) return i.editReply(h);
    await dm(user.id, { embeds: [new EmbedBuilder().setColor(RED).setTitle(`Tu as été banni de ${i.guild.name}`).setDescription(`Motif : ${reason}`)] });
    await i.guild.members.ban(user.id, { reason: `${reason} (par ${i.user.tag})`, deleteMessageSeconds: jours * 86400 });
    const n = await record(i, 'ban', user, reason);
    await logToChannel(caseEmbed('🔨 Bannissement', RED, user, i.user, reason, jours ? `Messages supprimés : ${jours} jour(s)` : null));
    return i.editReply(`✅ ${user.tag} est banni.${n ? ` (cas #${n})` : ''}`);
  },
  async kick(i) {
    const user = i.options.getUser('membre'), reason = i.options.getString('motif');
    const bad = protectedTarget(i, user); if (bad) return i.editReply('⚠️ ' + bad);
    const m = await i.guild.members.fetch(user.id).catch(() => null);
    if (!m) return i.editReply("⚠️ Cette personne n'est pas sur le serveur.");
    const h = hierarchy(i, m, 'kickable'); if (h) return i.editReply(h);
    await dm(user.id, { embeds: [new EmbedBuilder().setColor(ORANGE).setTitle(`Tu as été expulsé de ${i.guild.name}`).setDescription(`Motif : ${reason}`)] });
    await m.kick(`${reason} (par ${i.user.tag})`);
    const n = await record(i, 'kick', user, reason);
    await logToChannel(caseEmbed('👢 Expulsion', ORANGE, user, i.user, reason));
    return i.editReply(`✅ ${user.tag} est expulsé.${n ? ` (cas #${n})` : ''}`);
  },
  async timeout(i) {
    const user = i.options.getUser('membre'), min = i.options.getInteger('duree'), reason = i.options.getString('motif') ?? '';
    const bad = protectedTarget(i, user); if (bad) return i.editReply('⚠️ ' + bad);
    const m = await i.guild.members.fetch(user.id).catch(() => null);
    if (!m) return i.editReply("⚠️ Cette personne n'est pas sur le serveur.");
    const h = hierarchy(i, m, 'moderatable'); if (h) return i.editReply(h);
    await m.timeout(min ? min * 60000 : null, `${reason || 'Timeout'} (par ${i.user.tag})`);
    if (min) await dm(user.id, { embeds: [new EmbedBuilder().setColor(AMBER).setTitle(`Tu as été réduit au silence sur ${i.guild.name}`).setDescription(`Durée : ${min} min · Motif : ${reason || 'non précisé'}`)] });
    const n = await record(i, min ? 'timeout' : 'untimeout', user, reason);
    await logToChannel(caseEmbed(min ? '🔇 Timeout' : '🔊 Timeout levé', min ? AMBER : GREEN, user, i.user, reason, min ? `Durée : ${min} min` : null));
    return i.editReply(min ? `✅ ${user.tag} est réduit au silence ${min} min.${n ? ` (cas #${n})` : ''}` : `✅ Timeout de ${user.tag} levé.`);
  },
  async unban(i) {
    const id = i.options.getString('id').trim(), reason = i.options.getString('motif') ?? '';
    if (!/^\d{5,25}$/.test(id)) return i.editReply("⚠️ L'ID doit être un nombre.");
    await i.guild.members.unban(id, `${reason || 'Débannissement'} (par ${i.user.tag})`).catch(() => { throw new Error("cette personne n'est pas bannie"); });
    const n = await record(i, 'unban', { id, username: id }, reason);
    await logToChannel(caseEmbed('✅ Débannissement', GREEN, { id, username: id }, i.user, reason));
    return i.editReply(`✅ ${id} est débanni.${n ? ` (cas #${n})` : ''} S'il est dans la blacklist, retire-le aussi avec /bl retirer.`);
  },
  async purge(i) {
    const n = i.options.getInteger('nombre'), user = i.options.getUser('membre');
    let msgs = await i.channel.messages.fetch({ limit: 100 });
    if (user) msgs = msgs.filter((m) => m.author.id === user.id);
    const del = await i.channel.bulkDelete([...msgs.values()].slice(0, n), true);
    await logToChannel(new EmbedBuilder().setColor(GREY).setTitle('🧹 Purge').setTimestamp()
      .setDescription(`${del.size} message(s) supprimé(s) dans <#${i.channelId}> par <@${i.user.id}>${user ? ` (messages de <@${user.id}>)` : ''}.`));
    return i.editReply(`✅ ${del.size} message(s) supprimé(s). (Discord ne permet pas de supprimer ceux de plus de 14 jours.)`);
  },
  async warn(i) {
    const user = i.options.getUser('membre'), reason = i.options.getString('motif');
    const bad = protectedTarget(i, user); if (bad) return i.editReply('⚠️ ' + bad);
    const before = await site({ action: 'mod_history', target_id: user.id });
    const count = (before.cases ?? []).filter((c) => c.type === 'warn').length + 1;
    const n = await record(i, 'warn', user, reason);
    const sent = await dm(user.id, { embeds: [new EmbedBuilder().setColor(AMBER).setTitle(`⚠️ Avertissement sur ${i.guild.name}`).setDescription(`Motif : ${reason}\nC'est ton avertissement n°${count}.`)] });
    await logToChannel(caseEmbed(`⚠️ Avertissement n°${count}`, AMBER, user, i.user, reason));
    return i.editReply(`✅ ${user.tag} est averti (n°${count}${n ? `, cas #${n}` : ''}).${sent ? '' : ' Ses MP sont fermés : il n’a pas reçu le message.'}`);
  },
  async historique(i) {
    const user = i.options.getUser('membre');
    const r = await site({ action: 'mod_history', target_id: user.id });
    if (!r.ok) return i.editReply(`⚠️ ${siteErr(r)}.`);
    const lines = r.cases.map((c) => `**#${c.n}** · ${c.type} · ${frDate(c.at)} · ${c.reason || 'sans motif'} · par ${c.mod_name}`.slice(0, 300));
    return i.editReply({ embeds: [new EmbedBuilder().setColor(AMBER).setTitle(`📋 Historique · ${user.tag}`).setDescription(lines.join('\n').slice(0, 4000) || 'Aucune action de modération.')] });
  },
  async bl(i) {
    const sub = i.options.getSubcommand();
    if (sub === 'liste') {
      const r = await site({ action: 'bl_list' });
      if (!r.ok) return i.editReply(`⚠️ ${siteErr(r)}.`);
      const lines = r.list.map((x) => `• **${x.name || x.discord_id}** (\`${x.discord_id}\`) · ${x.reason} · par ${x.by}`.slice(0, 300));
      return i.editReply({ embeds: [new EmbedBuilder().setColor(RED).setTitle(`🚫 Blacklist · ${r.total}`).setDescription(lines.join('\n').slice(0, 4000) || 'Blacklist vide.')] });
    }
    if (sub === 'ajouter') {
      const user = i.options.getUser('membre'), reason = i.options.getString('motif');
      const bad = protectedTarget(i, user); if (bad) return i.editReply('⚠️ ' + bad);
      const r = await site({ action: 'bl_add', discord_id: user.id, name: user.displayName ?? user.username, reason, by: i.user.displayName });
      if (!r.ok) return i.editReply(`⚠️ ${siteErr(r)}.`);
      const m = await i.guild.members.fetch(user.id).catch(() => null), h = hierarchy(i, m, 'bannable');
      let banned = false;
      if (!h) banned = await i.guild.members.ban(user.id, { reason: `Blacklist : ${reason} (par ${i.user.tag})` }).then(() => true).catch(() => false);
      const n = await record(i, 'blacklist', user, reason);
      await logToChannel(caseEmbed('🚫 Blacklist', RED, user, i.user, reason, banned ? 'Banni du serveur.' : 'Pas banni (rôle supérieur ou permission manquante).'));
      return i.editReply(`✅ ${user.tag} est dans la blacklist du site${banned ? ' et banni du serveur' : ' (⚠️ ban impossible : ' + (h ? 'rôle supérieur' : 'erreur') + ')'}.${n ? ` (cas #${n})` : ''}`);
    }
    const id = i.options.getString('id').trim();
    const r = await site({ action: 'bl_remove', discord_id: id, by: i.user.displayName });
    if (!r.ok) return i.editReply(`⚠️ ${siteErr(r)}.`);
    const unbanned = await i.guild.members.unban(id, 'Retrait de la blacklist').then(() => true).catch(() => false);
    await logToChannel(new EmbedBuilder().setColor(GREEN).setTitle('✅ Retrait de la blacklist').setTimestamp().setDescription(`\`${id}\` retiré par <@${i.user.id}>${unbanned ? ' et débanni.' : '.'}`));
    return i.editReply(`✅ ${id} retiré de la blacklist${unbanned ? ' et débanni' : ' (il n’était pas banni)'}.`);
  },
  async config(i) {
    const sub = i.options.getSubcommand();
    if (sub === 'voir') {
      const lines = CHANNEL_KEYS.map(([k, name]) => `**${name}** : ${chanId(k) ? `<#${chanId(k)}>` : '*non réglé*'}`);
      lines.push(`**Rôle Client (radio)** : ${chanId('client_role') ? `<@&${chanId('client_role')}>` : '*rôle nommé « Client »*'}`);
      return i.editReply({ embeds: [new EmbedBuilder().setColor(0x2F6FDE).setTitle('⚙️ Réglages du bot').setDescription(lines.join('\n'))] });
    }
    const key = sub === 'client' ? 'client_role' : i.options.getString('fonction');
    const target = sub === 'client' ? i.options.getRole('role') : i.options.getChannel('salon');
    if (!CONFIG_KEYS.includes(key)) return i.editReply('⚠️ Réglage inconnu.');
    if (key === 'radio' && ![ChannelType.GuildVoice, ChannelType.GuildStageVoice].includes(target.type)) return i.editReply('⚠️ La radio doit être un salon vocal.');
    if (key !== 'radio' && sub !== 'client' && [ChannelType.GuildVoice, ChannelType.GuildStageVoice].includes(target.type)) return i.editReply('⚠️ Choisis un salon textuel pour cette fonction.');
    const r = await site({ action: 'bot_config_set', key, value: target.id, by: i.user.displayName });
    if (!r.ok) return i.editReply(`⚠️ ${siteErr(r)}.`);
    cfg[key] = target.id;
    if (key === 'rapports') await lockReports(i.guild);
    return i.editReply(`✅ ${sub === 'client' ? 'Rôle Client' : CHANNEL_KEYS.find(([k]) => k === key)[1]} : ${sub === 'client' ? `<@&${target.id}>` : `<#${target.id}>`}.` +
      (key === 'rapports' ? ' Le salon est réservé à la direction (personne d’autre ne voit les rapports).' : ''));
  },
};

export async function interaction(i) {
  if (!i.isChatInputCommand() || !handlers[i.commandName]) return false;
  if (!isStaff(i)) { await i.reply(DENIED); return true; }
  await i.deferReply({ flags: EPH });
  try { await handlers[i.commandName](i); }
  catch (err) { console.error(err); await i.editReply(`⚠️ Erreur : ${err.message}`).catch(() => {}); }
  return true;
}

export async function banBlacklisted(g, id, reason) {
  try { await g.members.ban(id, { reason: `Blacklist : ${reason}` }); return true; } catch { return false; }
}

/** Logs automatiques : messages supprimés / modifiés, arrivées, départs, changements de rôle, blacklist à l'arrivée. */
export function setup(client) {
  const mine = (g) => g?.id === GUILD_ID;
  const NOC = '*contenu non disponible (message ancien' + (MESSAGE_CONTENT ? ')*' : ' ou option MESSAGE_CONTENT désactivée)*');
  client.on('messageDelete', async (m) => {
    if (!mine(m.guild) || m.author?.bot || m.channelId === chanId('logs')) return;
    await logToChannel(new EmbedBuilder().setColor(GREY).setTitle('🗑️ Message supprimé').setTimestamp()
      .setDescription(`Salon : <#${m.channelId}>\nAuteur : ${m.author ? `<@${m.author.id}> (${m.author.tag})` : '*inconnu*'}\n\n${(m.content || NOC).slice(0, 1500)}`
        + (m.attachments?.size ? `\n📎 ${m.attachments.size} pièce(s) jointe(s)` : '')));
  });
  client.on('messageUpdate', async (o, n) => {
    if (!mine(n.guild) || n.author?.bot || !MESSAGE_CONTENT || o.content === n.content || !o.content || n.channelId === chanId('logs')) return;
    await logToChannel(new EmbedBuilder().setColor(AMBER).setTitle('✏️ Message modifié').setTimestamp()
      .setDescription(`Salon : <#${n.channelId}> · [Aller au message](${n.url})\nAuteur : <@${n.author.id}>`)
      .addFields({ name: 'Avant', value: o.content.slice(0, 1000) }, { name: 'Après', value: (n.content || '—').slice(0, 1000) }));
  });
  client.on('guildMemberAdd', async (m) => {
    if (!mine(m.guild)) return;
    const bl = await site({ action: 'bl_check', discord_id: m.id });
    if (bl.ok && bl.listed) {
      const done = await banBlacklisted(m.guild, m.id, bl.reason);
      await logToChannel(new EmbedBuilder().setColor(RED).setTitle('🚫 Blacklisté à l’arrivée').setTimestamp()
        .setDescription(`<@${m.id}> (${m.user.tag}) est dans la blacklist : ${bl.reason || 'sans motif'}\n${done ? 'Banni automatiquement.' : '⚠️ Ban impossible (permission ou rôle).'}`));
      return;
    }
    await logToChannel(new EmbedBuilder().setColor(GREEN).setTitle('📥 Arrivée').setTimestamp()
      .setDescription(`<@${m.id}> (${m.user.tag})\nCompte créé <t:${Math.floor(m.user.createdTimestamp / 1000)}:R>`));
  });
  client.on('guildMemberRemove', async (m) => {
    if (!mine(m.guild) || m.user.bot) return;
    const roles = m.roles?.cache?.filter((r) => r.id !== m.guild.id).map((r) => r.name).join(', ');
    await logToChannel(new EmbedBuilder().setColor(ORANGE).setTitle('📤 Départ').setTimestamp()
      .setDescription(`<@${m.id}> (${m.user.tag})${m.joinedTimestamp ? `\nArrivé <t:${Math.floor(m.joinedTimestamp / 1000)}:R>` : ''}${roles ? `\nRôles : ${roles.slice(0, 500)}` : ''}`));
  });
  client.on('guildMemberUpdate', async (o, n) => {
    if (!mine(n.guild) || n.user.bot || o.partial) return;
    const added = n.roles.cache.filter((r) => !o.roles.cache.has(r.id)), removed = o.roles.cache.filter((r) => !n.roles.cache.has(r.id));
    if (!added.size && !removed.size) return;
    await logToChannel(new EmbedBuilder().setColor(0x2F6FDE).setTitle('🎭 Rôles modifiés').setTimestamp().setDescription(`<@${n.id}> (${n.user.tag})`)
      .addFields(...(added.size ? [{ name: 'Ajoutés', value: added.map((r) => r.name).join(', ').slice(0, 1000) }] : []),
        ...(removed.size ? [{ name: 'Retirés', value: removed.map((r) => r.name).join(', ').slice(0, 1000) }] : [])));
  });
}
