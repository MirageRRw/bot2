// Rapports : /rapport (tout le monde, de n'importe où), boutons Pris en charge / Résolu / Classé / Fil privé, MP à l'auteur.
import {
  SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, PermissionFlagsBits as P,
} from 'discord.js';
import { EPH, site, siteErr, isStaff, DENIED, chan, chanId, guild, state, STAFF_ROLE, dm } from './lib.js';

const label = (n) => 'R-' + String(n).padStart(3, '0');
const STATUS = { take: ['Pris en charge', 0x2F6FDE], done: ['Résolu', 0x137A4B], close: ['Classé', 0x5B6E80] };

export const commands = [
  new SlashCommandBuilder().setName('rapport').setDescription('Signale un problème ou un conflit à la direction')
    .addStringOption((o) => o.setName('sujet').setDescription('Résumé en quelques mots').setRequired(true).setMaxLength(100))
    .addStringOption((o) => o.setName('description').setDescription('Explique ce qui s’est passé').setRequired(true).setMaxLength(1500))
    .addStringOption((o) => o.setName('concernes').setDescription('Personnes concernées (facultatif)').setMaxLength(200))
    .addBooleanOption((o) => o.setName('anonyme').setDescription('Ton nom ne sera pas affiché dans le rapport'))
    .addAttachmentOption((o) => o.setName('piece_jointe').setDescription('Capture d’écran ou fichier (facultatif)')),
];

const buttons = (n, closed = false) => new ActionRowBuilder().addComponents(
  ...(closed ? [] : [
    new ButtonBuilder().setCustomId(`rpt:take:${n}`).setLabel('Pris en charge').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId(`rpt:done:${n}`).setLabel('Résolu').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`rpt:close:${n}`).setLabel('Classé').setStyle(ButtonStyle.Secondary)]),
  new ButtonBuilder().setCustomId(`rpt:thread:${n}`).setLabel('Fil privé').setStyle(ButtonStyle.Secondary));

/** Le salon des rapports n'est visible que par la direction : personne d'autre ne peut lire les anciens rapports. */
export async function lockReports(g) {
  const ch = await chan(g, 'rapports');
  if (!ch?.permissionOverwrites) return false;
  const ow = (id) => ch.permissionOverwrites.cache.get(id);
  try {
    if (!ow(g.id)?.deny.has(P.ViewChannel)) await ch.permissionOverwrites.edit(g.id, { ViewChannel: false });
    if (STAFF_ROLE && !ow(STAFF_ROLE)?.allow.has(P.ViewChannel)) await ch.permissionOverwrites.edit(STAFF_ROLE, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true, CreatePrivateThreads: true, SendMessagesInThreads: true });
    if (!ow(state.client.user.id)?.allow.has(P.ViewChannel)) await ch.permissionOverwrites.edit(state.client.user.id, { ViewChannel: true, SendMessages: true, EmbedLinks: true, ReadMessageHistory: true, CreatePrivateThreads: true, SendMessagesInThreads: true, ManageThreads: true });
    return true;
  } catch (err) { console.error('Verrouillage du salon des rapports :', err.message); return false; }
}

async function rapport(i) {
  const ch = await chan(i.guild, 'rapports');
  if (!ch) return i.editReply('⚠️ Le salon des rapports est introuvable. Demande à la direction de le régler avec /config salon rapports.');
  const att = i.options.getAttachment('piece_jointe'), anonyme = i.options.getBoolean('anonyme') ?? false;
  const subject = i.options.getString('sujet'), description = i.options.getString('description'), concerned = i.options.getString('concernes') ?? '';
  const res = await site({ action: 'report_add', discord_id: i.user.id, name: i.user.displayName, subject, description, concerned, anonymous: anonyme, attachment: att?.url ?? '' });
  if (!res.ok) return i.editReply(`⚠️ ${siteErr(res)}.`);
  const e = new EmbedBuilder().setColor(0xE6A100).setTitle(`📝 Rapport #${res.label} · ${subject}`).setDescription(description).setTimestamp()
    .addFields({ name: 'Auteur', value: anonyme ? '*Anonyme*' : `<@${i.user.id}>`, inline: true }, { name: 'Statut', value: 'Nouveau', inline: true });
  if (concerned) e.addFields({ name: 'Personnes concernées', value: concerned });
  if (att) { if (att.contentType?.startsWith('image/')) e.setImage(att.url); else e.addFields({ name: 'Pièce jointe', value: `[${att.name}](${att.url})` }); }
  e.setFooter({ text: 'Statut : Nouveau' });
  const msg = await ch.send({ content: `<@&${STAFF_ROLE}> nouveau rapport`, embeds: [e], components: [buttons(res.num)], allowedMentions: { roles: [STAFF_ROLE] } });
  await site({ action: 'report_msg', num: res.num, message_id: msg.id, channel_id: ch.id });
  return i.editReply(`✅ Ton rapport **#${res.label}** a été transmis à la direction${anonyme ? ' de façon anonyme' : ''}. Tu seras prévenu(e) en message privé quand il avance.`);
}

async function onButton(i) {
  if (!isStaff(i)) return i.reply(DENIED);
  const [, action, numStr] = i.customId.split(':'), num = Number(numStr);
  if (action === 'thread') {
    const name = `rapport-${label(num).toLowerCase()}`;
    const existing = i.channel.threads?.cache.find((t) => t.name === name && !t.archived);
    if (existing) return i.reply({ content: `ℹ️ Le fil existe déjà : <#${existing.id}>`, flags: EPH });
    try {
      const t = await i.channel.threads.create({ name, type: ChannelType.PrivateThread, invitable: false, reason: `Fil privé du rapport ${label(num)}` });
      await t.members.add(i.user.id);
      await t.send(`🔒 Fil privé du rapport **#${label(num)}**. Ajoute ici (avec une mention) les personnes de la direction qui doivent en discuter.`);
      return i.reply({ content: `✅ Fil privé créé : <#${t.id}>`, flags: EPH });
    } catch (err) { return i.reply({ content: `⚠️ Impossible de créer le fil (permission « Créer des fils privés » manquante ?) : ${err.message}`, flags: EPH }); }
  }
  const [status, color] = STATUS[action] ?? [];
  if (!status) return false;
  await i.deferUpdate();
  const res = await site({ action: 'report_status', num, status, by: i.user.displayName });
  if (!res.ok) return i.followUp({ content: `⚠️ ${siteErr(res)}.`, flags: EPH });
  const embed = EmbedBuilder.from(i.message.embeds[0]).setColor(color).setFooter({ text: `Statut : ${status} · par ${i.user.displayName}` });
  const fields = (embed.data.fields ?? []).map((f) => (f.name === 'Statut' ? { ...f, value: status } : f));
  embed.setFields(fields);
  await i.editReply({ embeds: [embed], components: [buttons(num, status === 'Classé')] });
  await dm(res.author_did, { embeds: [new EmbedBuilder().setColor(color).setTitle(`📝 Ton rapport #${res.label} avance`).setDescription(`**${res.subject}**\nNouveau statut : **${status}**`).setTimestamp()] });
  return true;
}

export async function interaction(i) {
  if (i.isChatInputCommand() && i.commandName === 'rapport') { await i.deferReply({ flags: EPH }); await rapport(i); return true; }
  if (i.isButton() && i.customId.startsWith('rpt:')) { await onButton(i); return true; }
  return false;
}
