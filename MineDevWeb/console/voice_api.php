<?php
declare(strict_types=1);
require __DIR__ . '/bootstrap.php';
require __DIR__ . '/map_players.php';
require __DIR__ . '/player_positions.php';
require __DIR__ . '/voice_lib.php';

header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(['error' => 'POST required'], 405);
if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 32768) json_response(['error' => 'Request too large'], 413);
$raw = file_get_contents('php://input', false, null, 0, 32769);
$input = is_string($raw) && strlen($raw) <= 32768 ? json_decode($raw, true) : null;
if (!is_array($input) || !csrf_valid($input)) json_response(['error' => 'Sessão inválida'], 403);
$action = (string)($input['action'] ?? '');

try {
    if ($action === 'join') {
        $code = (string)($input['code'] ?? '');
        $newPeer = bin2hex(random_bytes(16));
        $fingerprint = hash_hmac('sha256', (string)($_SERVER['REMOTE_ADDR'] ?? ''), $APP_SECRET);
        $identity = voice_state(static function (array &$state) use ($code, $fingerprint, $newPeer): ?array {
            $now = time();
            $attempt = $state['attempts'][$fingerprint] ?? ['time' => $now, 'count' => 0];
            $attempt['count']++;
            $state['attempts'][$fingerprint] = $attempt;
            if ($attempt['count'] > 12 || !preg_match('/^[a-f0-9]{64}$/D', $code)) return null;
            $hash = hash('sha256', $code);
            $invite = $state['invites'][$hash] ?? null;
            if (!$invite) return null;
            unset($state['invites'][$hash]);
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
