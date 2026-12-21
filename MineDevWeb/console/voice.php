<?php
declare(strict_types=1);
require __DIR__ . '/bootstrap.php';
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
header('Permissions-Policy: microphone=(self), camera=()');
header("Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
?>
<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="csrf-token" content="<?= htmlspecialchars($_SESSION['csrf'], ENT_QUOTES, 'UTF-8') ?>">
  <title>MineDev · Voz</title>
  <link rel="stylesheet" href="assets/voice.css">
  <script src="assets/voice.js" defer></script>
</head>
<body>
  <main class="voice-card">
    <p class="voice-brand">MINEDEV / VOZ</p>
    <h1>Voz por proximidade</h1>
    <p>Escolha o mundo e informe sua GameTag. O código de confirmação será enviado em uma mensagem privada no Minecraft.</p>
    <form id="voiceChallenge">
      <label for="voiceInstance">Mundo</label>
      <select id="voiceInstance" required>
        <?php foreach (bedrock_instance_public_list() as $instance): ?>
        <option value="<?= htmlspecialchars($instance['id'], ENT_QUOTES, 'UTF-8') ?>"><?= htmlspecialchars($instance['name'], ENT_QUOTES, 'UTF-8') ?></option>
        <?php endforeach; ?>
      </select>
      <label for="voiceName">GameTag</label>
      <input id="voiceName" required maxlength="16" autocomplete="username" pattern="[A-Za-z0-9_ ]{1,16}">
      <button type="submit">Receber código no jogo</button>
    </form>
    <form id="voiceJoin" hidden>
      <label for="voiceCode">Código recebido no jogo</label>
      <input id="voiceCode" inputmode="numeric" autocomplete="one-time-code" required maxlength="8" pattern="[0-9]{8}">
      <button type="submit">Conectar microfone</button>
      <button id="voiceRetry" type="button">Solicitar outro código</button>
    </form>
    <section id="voiceControls" hidden>
      <p id="voiceIdentity"></p>
      <button id="voiceMute" type="button">Ativar microfone</button>
      <button id="voiceDeafen" type="button">Desativar áudio</button>
      <button id="voiceLeave" type="button">Desconectar</button>
      <h2>Jogadores próximos</h2>
      <ul id="voicePeers"></ul>
    </section>
    <p id="voiceStatus" role="status" aria-live="polite">Use HTTPS para acessar o microfone.</p>
    <div id="voiceAudio"></div>
  </main>
</body>
</html>
