
# GifBot

Aplicación de Discord para convertir imágenes o videos en GIF desde chats privados. Cada persona instala la app en su cuenta y usa `/gif`.

## Requisitos

- Node.js 20 o posterior
- Una aplicación creada en [Discord Developer Portal](https://discord.com/developers/applications)

## Preparación

1. Abre una terminal en esta carpeta y ejecuta `npm install`.
2. Copia `.env.example` como `.env`.
3. En `.env`, configura `DISCORD_TOKEN` y `DISCORD_CLIENT_ID` con los datos de tu aplicación.
4. En Developer Portal > Installation, habilita **User Install** y configura el scope `applications.commands`. No hace falta invitar el bot a un servidor.
5. Registra el comando con `npm run register`.
6. Inicia la aplicación con `npm start`.

Cada amigo que quiera usarla debe instalarla en su propia cuenta mediante el enlace de instalación de usuario.

## Uso

- En un chat privado compatible, usa `/gif archivo:<adjunto>` y selecciona la imagen o el video.
- El GIF conserva la proporción del original y se publica en el chat con una vista previa animada.

Discord no permite que una app instalada solo en una cuenta lea automáticamente mensajes normales o archivos enviados sin comando. Por eso se inicia la conversión con `/gif`.

Límites de conversión:

- Tamaño de entrada máximo: **25 MB** por archivo.
- Videos: se convierten sus primeros **30 segundos**.
- GIF de salida máximo: **20 MB**; si lo supera, el bot pedirá un video más corto.
- Se procesa un archivo por mensaje. Formatos admitidos: PNG, JPG, GIF, BMP, WebP, MP4, MOV, WebM, MKV y AVI.

Los archivos se procesan en una carpeta temporal que se elimina al terminar. Mantén el token privado y nunca lo subas al repositorio.
