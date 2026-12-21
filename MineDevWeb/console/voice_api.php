<?php
declare(strict_types=1);
require __DIR__ . '/bootstrap.php';
require __DIR__ . '/map_players.php';
require __DIR__ . '/player_positions.php';
require __DIR__ . '/voice_lib.php';
require __DIR__ . '/voice_challenge.php';

header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(['error' => 'POST required'], 405);
if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 32768) json_response(['error' => 'Request too large'], 413);
$raw = file_get_contents('php://input', false, null, 0, 32769);
$input = is_string($raw) && strlen($raw) <= 32768 ? json_decode($raw, true) : null;
if (!is_array($input) || !csrf_valid($input)) json_response(['error' => 'Sessão inválida'], 403);
$action = (string)($input['action'] ?? '');

try {
    if ($action === 'challenge') {
        $instance = (string)($input['instance'] ?? '');
        $name = trim((string)($input['name'] ?? ''));
        if (!bedrock_instance_config($instance) || !voice_challenge_command($name, '00000000'))
            json_response(['error' => 'Instância ou GameTag inválida.'], 400);
        $ipKey = 'issue-ip-' . hash_hmac('sha256', (string)($_SERVER['REMOTE_ADDR'] ?? ''), $APP_SECRET);
        $nameKey = 'issue-name-' . hash_hmac('sha256', $instance . ':' . strtolower($name), $APP_SECRET);
        $allowed = voice_state(static function (array &$state) use ($ipKey, $nameKey): bool {
            $now = time();
            if (count($state['attempts']) > 10000) return false;
            foreach ([[$ipKey, 5, 300], [$nameKey, 1, 60]] as [$key, $limit, $window]) {
                $entry = $state['attempts'][$key] ?? ['time' => $now, 'count' => 0];
                if ($now - $entry['time'] >= $window) $entry = ['time' => $now, 'count' => 0];
                if ($entry['count'] >= $limit) return false;
            }
            foreach ([$ipKey, $nameKey] as $key) {
                $window = $key === $ipKey ? 300 : 60;
                $entry = $state['attempts'][$key] ?? ['time' => $now, 'count' => 0];
                if ($now - $entry['time'] >= $window) $entry = ['time' => $now, 'count' => 0];
                $entry['count']++;
                $state['attempts'][$key] = $entry;
            }
            return true;
        });
        if (!$allowed) json_response(['error' => 'Muitas tentativas. Aguarde antes de solicitar outro código.'], 429);
        $telemetry = bedrock_request('/api/v1/telemetry', 'GET', null, $instance);
        $players = $telemetry['data']['players'] ?? [];
        $matched = null;
        if ($telemetry['ok'] && ($telemetry['data']['server']['status'] ?? '') === 'running' && ($players['stale'] ?? true) === false) {
            foreach (($players['names'] ?? []) as $online)
                if (is_string($online) && strcasecmp($online, $name) === 0) $matched = $online;
        }
        if ($matched === null) json_response(['error' => 'Jogador indisponível nessa instância. Entre no mundo e tente novamente.'], 409);
        $code = sprintf('%08d', random_int(0, 99999999));
        $command = voice_challenge_command($matched, $code);
        if ($command === null) json_response(['error' => 'GameTag não suportada.'], 400);
        $linkHash = null;
        $publicUrl = voice_public_url();
        if ($publicUrl !== null) {
            $token = bin2hex(random_bytes(32));
            $linkHash = hash('sha256', $token);
            voice_state(static function (array &$state) use ($linkHash, $instance, $matched): void {
                $state['links'][$linkHash] = ['instance' => $instance, 'name' => $matched, 'expires' => time() + 300];
            });
            $command = voice_link_command($matched, $publicUrl, $token) . ' | codigo: ' . $code;
        }
        $sent = bedrock_request('/api/v1/commands', 'POST', ['command' => $command], $instance);
        if (!$sent['ok'] || empty($sent['data']['sent'])) {
            if ($linkHash !== null) voice_state(static function (array &$state) use ($linkHash): void { unset($state['links'][$linkHash]); });
            json_response(['error' => 'Não foi possível enviar o código ao jogo.'], 503);
        }
        $nonce = bin2hex(random_bytes(16));
        $_SESSION['voice_challenge'] = ['instance' => $instance, 'name' => $matched, 'nonce' => $nonce,
            'digest' => voice_challenge_digest($code, $nonce, $APP_SECRET), 'expires' => time() + 300, 'tries' => 0];
        json_response(['ok' => true]);
    }
    if ($action === 'join' || $action === 'redeem-link') {
        $code = (string)($input['code'] ?? '');
        $challenge = $_SESSION['voice_challenge'] ?? [];
        if ($action === 'join' && (!is_array($challenge) || !voice_challenge_valid($challenge, $code, $APP_SECRET, time()))) {
            if (is_array($challenge) && isset($challenge['tries'])) $_SESSION['voice_challenge']['tries']++;
            json_response(['error' => 'Código inválido ou expirado. Solicite outro no jogo.'], 403);
        }
        $linkHash = null;
        if ($action === 'redeem-link') {
            $token = (string)($input['token'] ?? '');
            if (!preg_match('/^[a-f0-9]{64}$/D', $token)) json_response(['error' => 'Link inválido.'], 403);
            $linkHash = hash('sha256', $token);
        }
        unset($_SESSION['voice_challenge']);
        $newPeer = bin2hex(random_bytes(16));
        $identity = voice_state(static function (array &$state) use ($challenge, $newPeer, $linkHash): ?array {
            $now = time();
            if ($linkHash !== null) {
                $challenge = $state['links'][$linkHash] ?? null;
                if (!$challenge || $challenge['expires'] < $now) return null;
                unset($state['links'][$linkHash]);
            }
            $invite = ['instance' => $challenge['instance'], 'name' => $challenge['name']];
            foreach ($state['peers'] as $id => $other) {
                if ($other['instance'] === $invite['instance'] && strcasecmp($other['name'], $invite['name']) === 0) unset($state['peers'][$id]);
            }
            $state['peers'][$newPeer] = ['instance' => $invite['instance'], 'name' => $invite['name'], 'seen' => $now];
            return $invite;
        });
        if (!$identity) json_response(['error' => 'Código inválido ou expirado.'], 403);
        session_regenerate_id(true);
        $_SESSION['voice'] = ['instance' => $identity['instance'], 'name' => $identity['name'],
            'peer' => $newPeer];
        $voice = $_SESSION['voice'];
        session_write_close();
        json_response(['ok' => true, 'peer' => $voice['peer'], 'name' => $voice['name'],
            'iceServers' => voice_ice_servers($voice['peer'])]);
    }
    $voice = $_SESSION['voice'] ?? null;
    if ($action === 'leave') unset($_SESSION['voice']);
    session_write_close();
    if (!is_array($voice)) json_response(['error' => 'Entre com um convite válido.'], 403);
    $instance = $voice['instance'];
    $peer = $voice['peer'];
    if ($action === 'leave') {
        voice_state(static function (array &$state) use ($peer): void { unset($state['peers'][$peer]); });
        json_response(['ok' => true]);
    }
    if (!in_array($action, ['poll', 'signal'], true)) json_response(['error' => 'Ação inválida'], 400);
    $snapshot = player_positions_snapshot($instance);
    $position = voice_position($snapshot, $voice['name']);
    $result = voice_state(static function (array &$state) use ($voice, $peer, $instance, $snapshot, $position, $action, $input): array {
        if (!isset($state['peers'][$peer])) return ['error' => 'Sessão de voz expirada. Solicite outro convite.'];
        if (!$position) {
            $state['peers'][$peer]['seen'] = time();
            return ['available' => false, 'peers' => [], 'signals' => []];
        }
        foreach ($state['peers'] as $id => $other) {
            if ($id !== $peer && $other['instance'] === $instance && strcasecmp($other['name'], $voice['name']) === 0)
                unset($state['peers'][$id]);
        }
        $state['peers'][$peer] = ['instance' => $instance, 'name' => $voice['name'], 'seen' => time()];
        $near = [];
        foreach ($state['peers'] as $id => $other) {
            if ($id === $peer || $other['instance'] !== $instance) continue;
            $distance = voice_distance($position, voice_position($snapshot, $other['name']));
            if ($distance !== null && $distance <= 40) $near[$id] = ['id' => $id, 'name' => $other['name'], 'distance' => round($distance, 1)];
        }
        if ($action === 'signal') {
            $target = (string)($input['target'] ?? '');
            $signal = $input['signal'] ?? null;
            if (!isset($near[$target]) || !is_array($signal) || count($state['signals']) >= 200)
                return ['error' => 'Destinatário indisponível'];
            $kind = $signal['type'] ?? '';
            if (!in_array($kind, ['offer', 'answer', 'ice'], true) || strlen(json_encode($signal, JSON_THROW_ON_ERROR)) > 16000)
                return ['error' => 'Sinal inválido'];
            $state['signals'][] = ['from' => $peer, 'to' => $target, 'instance' => $instance, 'signal' => $signal, 'time' => time()];
            return ['ok' => true];
        }
        $signals = [];
        foreach ($state['signals'] as $key => $item) {
            if ($item['to'] !== $peer || $item['instance'] !== $instance) continue;
            if (isset($near[$item['from']])) $signals[] = ['from' => $item['from'], 'signal' => $item['signal']];
            unset($state['signals'][$key]);
        }
        return ['available' => true, 'peers' => array_values($near), 'signals' => $signals];
    });
    json_response($result, isset($result['error']) ? 400 : 200);
} catch (Throwable $error) {
    error_log('MineDev voice service unavailable');
    json_response(['error' => 'Serviço de voz indisponível.'], 503);
}
