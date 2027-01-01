<?php
declare(strict_types=1);
require __DIR__ . '/bootstrap.php';
header('Cache-Control: no-store');
header('Content-Type: text/html; charset=UTF-8');
header('Referrer-Policy: no-referrer');
header('Permissions-Policy: microphone=(self), speaker-selection=(self), autoplay=(self), camera=()');
header("Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
?>
<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="interface-revision" content="1">
<meta name="csrf-token" content="<?= htmlspecialchars($_SESSION['csrf'], ENT_QUOTES, 'UTF-8') ?>">
<link rel="icon" href="assets/icon.svg" type="image/svg+xml">
<title>MineChat Desktop</title><link rel="stylesheet" href="assets/app.css?v=45"><link rel="stylesheet" href="assets/voice-desktop.css?v=39"><script src="assets/voice-desktop.js?v=unlimited1" defer></script><link rel="stylesheet" href="assets/themes.css?v=3"><script src="assets/interface.js?v=4"></script></head>
<body><?php require __DIR__ . '/icons.php'; ?><main><header><img src="assets/icon-192.png" alt=""><div><h1>Mine<span>Chat</span></h1><small>VOZ POR PROXIMIDADE</small></div></header><section id="updateGate"><p id="updateMessage">Verificando versão…</p><button id="updateNow" class="primary" type="button">Atualizar MineChat</button></section><div id="workspace" hidden>
<form id="voiceJoin"><p class="hint">Digite /m:voz no Minecraft e informe o código privado.</p><label for="voiceCode">Código de 10 dígitos</label><input id="voiceCode" maxlength="10" pattern="[0-9]{10}" required autocomplete="off" inputmode="numeric"><p id="voiceRemembered" hidden></p><div class="join-actions"><button id="voiceForget" type="button" hidden>Desvincular</button><button class="primary" type="submit">Ativar voz</button></div></form>
<section class="devices"><div><label for="mic">Microfone</label><select id="mic"><option value="">Padrão do Windows</option></select></div><div><label for="speaker">Saída de áudio</label><select id="speaker"><option value="">Padrão do Windows</option></select></div><button id="testSound" type="button" title="Testar saída de áudio" aria-label="Testar saída de áudio"><svg class="ui-icon" aria-hidden="true"><use href="#i-speaker"/></svg><span>Testar</span></button></section>
<section id="voiceControls" hidden><div class="voice-meter"><div class="identity-row"><div id="voiceIdentity"></div></div><canvas id="wave" width="400" height="72" aria-label="Nível do microfone"></canvas><label for="gain">Amplificar volume do chat <output id="gainValue">2,5×</output></label><input type="range" id="gain" min="0.5" max="4" step="0.5" value="2.5"></div><div class="voice-options">
<div class="actions"><button id="voiceMute" type="button" aria-pressed="false">Ativar microfone</button><button id="voiceDeafen" type="button" aria-pressed="true">Desativar áudio</button><button id="ptt" type="button" aria-pressed="false" data-state="off" title="Ativar Push-to-talk">Push-to-talk (F8)</button><button id="voiceLeave" class="primary">Encerrar chat</button></div></div></section>
<p id="voiceStatus" role="status">Conectando ao MineDev…</p><div id="voiceAudio"></div></div><footer><div class="footer-shortcut"><button id="debugToggle" type="button" aria-pressed="false" aria-label="Mostrar diagnóstico de áudio" title="Mostrar diagnóstico de áudio"><svg class="ui-icon" aria-hidden="true"><use href="#i-debug"/></svg></button><span>Ctrl + Shift + M · Silenciar microfone</span></div><small id="audioTransport" hidden aria-live="off">Envio 0 · Recepção 0 · Nível recebido 0%</small><div class="update-controls"><span id="updateNotice" role="status" aria-live="polite"></span><button id="updates" type="button" title="Verificar atualizações" aria-label="Verificar atualizações"><svg class="ui-icon" aria-hidden="true"><use href="#i-refresh"/></svg></button></div></footer>
</main></body></html>
