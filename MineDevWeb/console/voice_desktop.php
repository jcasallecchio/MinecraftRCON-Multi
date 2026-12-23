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
<meta name="csrf-token" content="<?= htmlspecialchars($_SESSION['csrf'], ENT_QUOTES, 'UTF-8') ?>">
<title>MineChat Desktop</title><link rel="stylesheet" href="assets/voice-desktop.css?v=102b"><script src="assets/voice-desktop.js?v=102b" defer></script></head>
<body><main><header><img src="assets/icon-192.png" alt=""><div><h1>Mine<span>Chat</span></h1><small>VOZ POR PROXIMIDADE</small></div></header><section id="updateGate"><p id="updateMessage">Verificando versão…</p><button id="updateNow" class="primary" type="button">Atualizar MineChat</button></section><div id="workspace" hidden>
<form id="voiceJoin"><p class="hint">Digite /m:voz no Minecraft e informe o código privado.</p><label for="voiceCode">Código de 10 dígitos</label><input id="voiceCode" maxlength="10" pattern="[0-9]{10}" required autocomplete="off" inputmode="numeric"><p id="voiceRemembered" hidden></p><div class="join-actions"><button id="voiceForget" type="button" hidden>Desvincular</button><button class="primary" type="submit">Ativar voz</button></div></form>
<section class="devices"><div><label for="mic">Microfone</label><select id="mic"><option value="">Padrão do Windows</option></select></div><div><label for="speaker">Saída de áudio</label><select id="speaker"><option value="">Padrão do Windows</option></select></div><button id="testSound" type="button" title="Testar saída de áudio">Testar</button></section>
<section id="voiceControls" hidden><div class="voice-meter"><div class="identity-row"><div id="voiceIdentity"></div></div><canvas id="wave" width="400" height="72" aria-label="Nível do microfone"></canvas><label for="gain">Amplificar volume do chat <output id="gainValue">2,5×</output></label><input type="range" id="gain" min="0.5" max="4" step="0.5" value="2.5"></div><div class="voice-options"><div class="audio-checks"><label class="check"><input type="checkbox" id="ptt"> Push-to-talk (F8)</label><label class="check"><input type="checkbox" id="directPlayback" checked title="Usa a reprodução WebRTC direta. O volume máximo é limitado à saída do Windows."> Reprodução direta</label></div><small id="audioTransport" aria-live="off"></small>
<div class="actions"><button id="voiceMute" type="button" aria-pressed="false">Ativar microfone</button><button id="voiceDeafen" type="button" aria-pressed="true">Desativar áudio</button><button id="voiceLeave" class="primary">Encerrar chat</button></div></div></section>
<p id="voiceStatus" role="status">Conectando ao MineDev…</p><div id="voiceAudio"></div></div><footer>Ctrl + Shift + M · Silenciar microfone <button id="updates" type="button" title="Verificar atualizações" aria-label="Verificar atualizações">↻</button></footer>
</main></body></html>
