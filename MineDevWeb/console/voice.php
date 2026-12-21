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
    <p>Entre com o convite do administrador. Você ouvirá jogadores a até 40 blocos, na mesma dimensão.</p>
    <form id="voiceJoin">
      <label for="voiceCode">Código de convite</label>
      <input id="voiceCode" autocomplete="off" spellcheck="false" required maxlength="64" pattern="[a-f0-9]{64}">
      <button type="submit">Conectar microfone</button>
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
