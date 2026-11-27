// /embed : création par formulaire, modèles enregistrés, modification d'un embed déjà envoyé.
import {
  SlashCommandBuilder, EmbedBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder, ChannelType,
} from 'discord.js';
import { EPH, site, siteErr, isStaff, DENIED, hexColor, isUrl } from './lib.js';

const TEXT_TYPES = [ChannelType.GuildText, ChannelType.GuildAnnouncement];
const salonOpt = (o) => o.setName('salon').setDescription('Salon où envoyer (le salon actuel par défaut)').addChannelTypes(...TEXT_TYPES);

export const commands = [
  new SlashCommandBuilder().setName('embed').setDescription('Crée ou modifie un message intégré (embed)')
    .addSubcommand((s) => s.setName('creer').setDescription('Créer un embed avec un formulaire').addChannelOption(salonOpt))
    .addSubcommand((s) => s.setName('modele').setDescription('Partir d’un modèle enregistré')
      .addStringOption((o) => o.setName('nom').setDescription('Nom du modèle').setRequired(true).setMaxLength(40)).addChannelOption(salonOpt))
    .addSubcommand((s) => s.setName('modeles').setDescription('Lister les modèles enregistrés'))
    .addSubcommand((s) => s.setName('modifier').setDescription('Modifier un embed déjà envoyé par le bot')
      .addStringOption((o) => o.setName('message').setDescription('ID du message (clic droit › Copier l’identifiant)').setRequired(true).setMaxLength(25))
      .addChannelOption(salonOpt))
    .addSubcommand((s) => s.setName('supprimer-modele').setDescription('Supprimer un modèle')
      .addStringOption((o) => o.setName('nom').setDescription('Nom du modèle').setRequired(true).setMaxLength(40))),
];

const field = (id, label, style, required, max, value, placeholder) => {
  const t = new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style).setRequired(required).setMaxLength(max);
  if (value) t.setValue(String(value).slice(0, max));
  if (placeholder) t.setPlaceholder(placeholder);
  return new ActionRowBuilder().addComponents(t);
};
const modal = (customId, title, v = {}) => new ModalBuilder().setCustomId(customId).setTitle(title).addComponents(
  field('titre', 'Titre (facultatif)', TextInputStyle.Short, false, 256, v.title),
  field('texte', 'Texte', TextInputStyle.Paragraph, true, 4000, v.description),
  field('couleur', 'Couleur (ex. #E6A100)', TextInputStyle.Short, false, 7, v.color, '#2F6FDE'),
  field('image', 'Image (lien https://…)', TextInputStyle.Short, false, 500, v.image),
  field('modele', 'Enregistrer comme modèle (nom)', TextInputStyle.Short, false, 40));

async function command(i) {
  const sub = i.options.getSubcommand(), salon = i.options.getChannel('salon');
  if (sub === 'creer') return i.showModal(modal(`embed:new:${salon?.id ?? i.channelId}`, 'Nouvel embed'));
  if (sub === 'modele') {
    const r = await site({ action: 'tpl_get', name: i.options.getString('nom') });
    if (!r.ok) return i.reply({ content: r.error === 'not_found' ? '⚠️ Modèle introuvable. Voir /embed modeles.' : `⚠️ ${siteErr(r)}.`, flags: EPH });
    return i.showModal(modal(`embed:new:${salon?.id ?? i.channelId}`, 'Embed depuis un modèle', r.tpl));
  }
  if (sub === 'modifier') {
    const ch = salon ?? i.channel, msg = await ch.messages.fetch(i.options.getString('message').trim()).catch(() => null);
    if (!msg) return i.reply({ content: `⚠️ Message introuvable dans <#${ch.id}> (précise le salon avec l’option « salon »).`, flags: EPH });
    if (msg.author.id !== i.client.user.id || !msg.embeds[0]) return i.reply({ content: '⚠️ Je ne peux modifier que mes propres embeds.', flags: EPH });
    const e = msg.embeds[0];
    return i.showModal(modal(`embed:edit:${ch.id}:${msg.id}`, 'Modifier l’embed', { title: e.title, description: e.description, color: e.hexColor, image: e.image?.url }));
  }
  await i.deferReply({ flags: EPH });
  if (sub === 'modeles') {
    const r = await site({ action: 'tpl_list' });
    return i.editReply(r.ok ? (r.names.length ? `📚 Modèles : ${r.names.map((n) => `\`${n}\``).join(', ')}` : 'Aucun modèle enregistré. Remplis le champ « modèle » du formulaire /embed creer pour en créer.') : `⚠️ ${siteErr(r)}.`);
  }
  if (sub === 'supprimer-modele') {
    const r = await site({ action: 'tpl_delete', name: i.options.getString('nom') });
    return i.editReply(r.ok ? '✅ Modèle supprimé (s’il existait).' : `⚠️ ${siteErr(r)}.`);
  }
}

const buildEmbed = (f) => {
  const e = new EmbedBuilder().setColor(hexColor(f.couleur)).setDescription(f.texte);
  if (f.titre) e.setTitle(f.titre);
  if (isUrl(f.image)) e.setImage(f.image.trim());
  return e;
};
const read = (i) => Object.fromEntries(['titre', 'texte', 'couleur', 'image', 'modele'].map((k) => [k, i.fields.getTextInputValue(k).trim()]));

async function submit(i) {
  const [, kind, chId, msgId] = i.customId.split(':');
  const f = read(i), e = buildEmbed(f);
  await i.deferReply({ flags: EPH });
  const ch = await i.guild.channels.fetch(chId).catch(() => null);
  if (!ch) return i.editReply('⚠️ Salon introuvable.');
  let sent;
  if (kind === 'edit') {
    const msg = await ch.messages.fetch(msgId).catch(() => null);
    if (!msg) return i.editReply('⚠️ Message introuvable.');
    sent = await msg.edit({ embeds: [e] });
  } else sent = await ch.send({ embeds: [e], allowedMentions: { parse: [] } });
  let note = f.image && !isUrl(f.image) ? '\n⚠️ Image ignorée : le lien doit commencer par https://' : '';
  if (f.modele) {
    const r = await site({ action: 'tpl_save', name: f.modele, title: f.titre, description: f.texte, color: f.couleur, image: isUrl(f.image) ? f.image : '' });
    note += r.ok ? `\n💾 Modèle « ${f.modele.toLowerCase()} » enregistré.` : `\n⚠️ Modèle non enregistré : ${siteErr(r)}.`;
  }
  return i.editReply(`✅ Embed ${kind === 'edit' ? 'modifié' : 'envoyé'} : ${sent.url}${note}`);
}

export async function interaction(i) {
  if (i.isChatInputCommand() && i.commandName === 'embed') {
    if (!isStaff(i)) { await i.reply(DENIED); return true; }
    try { await command(i); } catch (err) { console.error(err); const m = { content: `⚠️ Erreur : ${err.message}`, flags: EPH }; await (i.deferred || i.replied ? i.followUp(m) : i.reply(m)).catch(() => {}); }
    return true;
  }
  if (i.isModalSubmit() && i.customId.startsWith('embed:')) {
    if (!isStaff(i)) { await i.reply(DENIED); return true; }
    try { await submit(i); } catch (err) { console.error(err); await (i.deferred ? i.editReply(`⚠️ Erreur : ${err.message}`) : i.reply({ content: `⚠️ Erreur : ${err.message}`, flags: EPH })).catch(() => {}); }
    return true;
  }
  return false;
}
