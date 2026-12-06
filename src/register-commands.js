require('dotenv').config();

const {
  ApplicationIntegrationType,
  InteractionContextType,
  REST,
  Routes,
  SlashCommandBuilder,
} = require('discord.js');

const { DISCORD_TOKEN, DISCORD_CLIENT_ID } = process.env;

if (!DISCORD_TOKEN || !DISCORD_CLIENT_ID) {
  throw new Error('Set DISCORD_TOKEN and DISCORD_CLIENT_ID in your .env file.');
}

const commands = [
  new SlashCommandBuilder()
    .setName('gif')
    .setDescription('Convierte una imagen o video adjunto en un GIF.')
    .setIntegrationTypes([ApplicationIntegrationType.UserInstall])
    .setContexts([InteractionContextType.BotDM, InteractionContextType.PrivateChannel])
    .addAttachmentOption((option) =>
      option
        .setName('archivo')
        .setDescription('Imagen o video (máx. 25 MB; videos de hasta 30 segundos).')
        .setRequired(true),
    ),
].map((command) => command.toJSON());

const rest = new REST({ version: '10' }).setToken(DISCORD_TOKEN);

rest
  .put(Routes.applicationCommands(DISCORD_CLIENT_ID), { body: commands })
  .then(() => {
    console.log('Comando /gif registrado para instalación en cuentas de usuario.');
  })
  .catch((error) => {
    console.error('No se pudieron registrar los comandos:', error);
    process.exitCode = 1;
  });
