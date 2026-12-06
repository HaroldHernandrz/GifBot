require('dotenv').config();

const {
  AttachmentBuilder,
  Client,
  EmbedBuilder,
  Events,
  GatewayIntentBits,
} = require('discord.js');
const { createGif } = require('./media');

const { DISCORD_TOKEN } = process.env;

if (!DISCORD_TOKEN) {
  throw new Error('Set DISCORD_TOKEN in your .env file.');
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
  ],
});

client.once(Events.ClientReady, (readyClient) => {
  console.log(`GifBot está listo como ${readyClient.user.tag}.`);
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand() || interaction.commandName !== 'gif') return;

  const attachment = interaction.options.getAttachment('archivo');

  await interaction.deferReply();

  try {
    const output = await createGif(attachment);
    const fileName = `gifbot-${Date.now()}.gif`;
    const file = new AttachmentBuilder(output, { name: fileName });
    const preview = new EmbedBuilder().setImage(`attachment://${fileName}`);
    await interaction.editReply({
      content: '¡Listo! Aquí tienes tu GIF:',
      embeds: [preview],
      files: [file],
    });
  } catch (error) {
    console.error('Error creando el GIF:', error);
    await interaction.editReply({
      content: error.message || 'No se pudo convertir ese archivo. Inténtalo de nuevo.',
    });
  }
});

client.login(DISCORD_TOKEN).catch((error) => {
  console.error('No se pudo iniciar sesión con Discord:', error);
  process.exitCode = 1;
});
