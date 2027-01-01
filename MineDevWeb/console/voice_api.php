<?php
declare(strict_types=1);
require __DIR__ . '/bootstrap.php';
require __DIR__ . '/map_players.php';
require __DIR__ . '/player_positions.php';
require __DIR__ . '/voice_lib.php';
require __DIR__ . '/voice_device.php';

header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
if ($_SERVER['REQUEST_METHOD'] === 'GET' && ($_GET['action'] ?? '') === 'session') {
    json_response(['csrf' => $_SESSION['csrf']]);
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(['error' => 'POST required'], 405);
if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 32768) json_response(['error' => 'Request too large'], 413);
$raw = file_get_contents('php://input', false, null, 0, 32769);
$input = is_string($raw) && strlen($raw) <= 32768 ? json_decode($raw, true) : null;
if (!is_array($input) || !csrf_valid($input)) json_response(['error' => 'Sessão inválida'], 403);
$action = (string)($input['action'] ?? '');
$platform = voice_client_platform((string)($_SERVER['HTTP_USER_AGENT'] ?? ''));

try {
    if ($action === 'device-status' || $action === 'connect' || $action === 'forget') {
        $hash = voice_device_hash();
        $identity = voice_state(static function (array &$state) use ($hash, $action, $platform): ?array {
            $device = $hash !== null ? ($state['devices'][$hash] ?? null) : null;
            if (!$device) return null;
            if ($action === 'forget') {
                unset($state['devices'][$hash]);
                foreach ($state['peers'] as $id => $peer) {
                    if (($peer['device'] ?? null) === $hash) unset($state['peers'][$id]);
                }
                return null;
            }
            if ($platform !== null) $device['platform'] = $state['devices'][$hash]['platform'] = $platform;
            if ($action === 'connect') $device['expires'] = $state['devices'][$hash]['expires'] = time() + VOICE_DEVICE_LIFETIME;
            if ($action === 'connect') $state['devices'][$hash]['lastAccess'] = time();
            $device['muted'] = (bool)($state['devices'][$hash]['muted'] ?? false);
            return $device + ['device' => $hash];
        });
        if ($action === 'forget') {
            unset($_SESSION['voice']);
            voice_device_cookie('', time() - 3600);
            json_response(['ok' => true]);
        }
        if ($action === 'device-status') json_response($identity ? voice_profile($identity) : ['name' => null]);
        if (!$identity || !bedrock_instance_config($identity['instance']))
            json_response(['error' => 'Dispositivo não reconhecido. Use /voz no jogo.'], 403);
        $identity = voice_refresh_identity($identity);
        voice_device_cookie((string)$_COOKIE[VOICE_DEVICE_COOKIE], time() + VOICE_DEVICE_LIFETIME);
        voice_connect($identity);
    }
    if ($action === 'redeem' || $action === 'bind') {
        $code = (string)($input['code'] ?? '');
        if (!preg_match('/^[0-9]{10}$/D', $code)) json_response(['error' => 'Informe os 10 dígitos.'], 400);
        $ip = 'redeem-ip-' . hash_hmac('sha256', (string)($_SERVER['REMOTE_ADDR'] ?? ''), $APP_SECRET);
        $allowed = voice_state(static function (array &$state) use ($ip): bool {
            $now = time();
            if (count($state['attempts']) > 10000) return false;
            foreach ([[$ip, 8], ['redeem-global', 100]] as [$key, $limit]) {
                $entry = $state['attempts'][$key] ?? ['time' => $now, 'count' => 0];
                if ($now - $entry['time'] >= 300) $entry = ['time' => $now, 'count' => 0];
                if ($entry['count'] >= $limit) return false;
            }
            foreach ([$ip, 'redeem-global'] as $key) {
                $entry = $state['attempts'][$key] ?? ['time' => $now, 'count' => 0];
                if ($now - $entry['time'] >= 300) $entry = ['time' => $now, 'count' => 0];
                $entry['count']++;
                $state['attempts'][$key] = $entry;
            }
            return true;
        });
        if (!$allowed) json_response(['error' => 'Muitas tentativas. Aguarde 5 minutos.'], 429);
        $identity = null;
        foreach (bedrock_instance_public_list() as $instance) {
            $result = bedrock_request('/api/v1/voice/redeem', 'POST', ['code' => $code], $instance['id']);
            $name = $result['data']['name'] ?? null;
            if ($result['ok'] && is_string($name) && preg_match('/^[A-Za-z0-9_ ]{1,16}$/D', $name)) {
                $identity = ['instance' => $instance['id'], 'name' => $name];
                break;
            }
        }
        if (!$identity) json_response(['error' => 'Código inválido ou expirado. Envie /voz no jogo novamente.'], 403);
        $token = bin2hex(random_bytes(32));
        $hash = hash('sha256', $token);
        $old = voice_device_hash();
        $identity += ['linked' => time(), 'expires' => time() + VOICE_DEVICE_LIFETIME];
        if ($platform !== null) $identity['platform'] = $platform;
        voice_state(static function (array &$state) use ($hash, $old, $identity): void {
            if ($old !== null) unset($state['devices'][$old]);
            if (count($state['devices']) >= 1000) throw new RuntimeException('Device limit reached');
            $state['devices'][$hash] = $identity;
        });
        voice_device_cookie($token, time() + VOICE_DEVICE_LIFETIME);
        if ($action === 'bind') {
            unset($_SESSION['voice']);
            session_regenerate_id(true);
            json_response(voice_profile($identity));
        }
        voice_connect($identity + ['device' => $hash]);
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
    if (($voice['iceVersion'] ?? '') !== voice_ice_version()) {
        json_response(['error'=>'Configuração de voz atualizada. Reconecte a voz.', 'expired'=>true], 409);
    }
    try {
        $snapshot = player_positions_snapshot($instance);
    } catch (Throwable $error) {
        $snapshot = [];
    }
    $position = voice_position($snapshot, $voice['name']);
    $discover = $action === 'poll' && $position === null && isset($voice['device']) &&
        voice_state(static function (array &$state) use ($peer): bool {
            if (!isset($state['peers'][$peer]) ||
                time() - (int)($state['peers'][$peer]['discoveryAt'] ?? 0) < 10) return false;
            $state['peers'][$peer]['discoveryAt'] = time();
            return true;
        });
    if ($discover) {
        $updated = voice_refresh_identity($voice);
        if ($updated['instance'] !== $instance) {
            voice_state(static function (array &$state) use ($peer): void {
                unset($state['peers'][$peer]);
            });
            // Existing clients reconnect automatically and negotiate fresh peers.
            json_response(['error' => 'Mundo de voz atualizado.', 'expired' => true], 409);
        }
    }
    $result = voice_state(static function (array &$state) use ($voice, $peer, $instance, $snapshot, $position, $action, $input, $platform): array {
        if (!isset($state['peers'][$peer]) || (isset($voice['device']) && !isset($state['devices'][$voice['device']]))) {
            return ['error' => 'Sessão de voz expirada.', 'expired' => true];
        }
        if ($action === 'poll') {
            if ($platform !== null && isset($voice['device'])) {
                $state['devices'][$voice['device']]['platform'] = $platform;
                $state['peers'][$peer]['platform'] = $platform;
            }
            unset($state['peers'][$peer]['quality']);
            $quality = $input['quality'] ?? null;
            if ($position && is_array($quality)) {
                foreach (['rttMs','bufferMs'] as $field) {
                    $ms = $quality[$field] ?? null;
                    if (is_int($ms) && $ms >= 0 && $ms <= 60000)
                        $state['peers'][$peer]['quality'][$field] = $ms;
                }
                foreach (['rxPackets','txPackets','rxLevel','txLevel','connected'] as $field) {
                    $value=$quality[$field] ?? null;
                    $max= in_array($field,['rxLevel','txLevel'],true) ? 1000 : ($field==='connected' ? 100 : 2147483647);
                    if (is_int($value) && $value >= 0 && $value <= $max)
                        $state['peers'][$peer]['quality'][$field]=$value;
                }
                if (is_bool($quality['relay'] ?? null))
                    $state['peers'][$peer]['quality']['relay'] = $quality['relay'];
            }
        }
        if (!$position) {
            $state['peers'][$peer]['seen'] = time();
            return ['available' => false, 'peers' => [], 'signals' => []];
        }
        foreach ($state['peers'] as $id => $other) {
            if ($id !== $peer && $other['instance'] === $instance && strcasecmp($other['name'], $voice['name']) === 0)
                unset($state['peers'][$id]);
        }
        $state['peers'][$peer]['seen'] = time();
        $device = $voice['device'] ?? null;
        $forcedMute = $device !== null && !empty($state['devices'][$device]['muted']);
        if ($device !== null && !empty($input['speaking']) && !$forcedMute)
            $state['peers'][$peer]['speakingUntil'] = time() + 5;
        $range = voice_range($state, $instance);
        $rangeAware = ($input['rangeAware'] ?? false) === true;
        $unlimitedAware = ($input['unlimitedAware'] ?? false) === true;
        $unlimited = $range === VOICE_RANGE_UNLIMITED;
        $near = [];
        foreach ($state['peers'] as $id => $other) {
            if ($id === $peer || $other['instance'] !== $instance) continue;
            $distance = voice_distance($position, voice_position($snapshot, $other['name']));
            if ($distance !== null && ($unlimited || $distance <= $range)) {
                // Legacy clients attenuate over 40 blocks. Scale for those clients only.
                // Older clients clamp range to 200. Give them full-volume audio
                // until they support the unlimited flag.
                $clientDistance = $unlimited ? ($unlimitedAware ? $distance : 0.0)
                    : ($rangeAware ? $distance : $distance * VOICE_RANGE_DEFAULT / $range);
                $near[$id] = ['id' => $id, 'name' => $other['name'], 'distance' => round($clientDistance, 1)];
            }
        }
        foreach ($state['monitors'] as $id => $monitor) {
            if ($monitor['target'] === $peer)
                $near[$id] = ['id'=>$id, 'name'=>'Monitor administrativo', 'distance'=>0];
        }
        if ($action === 'signal') {
            $target = (string)($input['target'] ?? '');
            $signal = $input['signal'] ?? null;
            if (!isset($near[$target]) || !is_array($signal) || count($state['signals']) >= 200)
                return ['error' => 'Destinatário indisponível'];
            $kind = $signal['type'] ?? '';
            if (!in_array($kind, ['offer', 'answer', 'ice'], true) || strlen(json_encode($signal, JSON_THROW_ON_ERROR)) > 16000)
                return ['error' => 'Sinal inválido'];
            // Keep only timestamps by category for live diagnostics, no SDP or addresses.
            $category=$kind;
            if ($kind==='ice' && is_string($signal['candidate']['candidate'] ?? null) &&
                preg_match('/\btyp (host|srflx|relay|prflx)\b/', $signal['candidate']['candidate'], $matches)) {
                $category=$matches[1];
            }
            $state['peers'][$peer]['lastSignal'][$category]=time();
            $state['signals'][] = ['from' => $peer, 'to' => $target, 'instance' => $instance, 'signal' => $signal, 'time' => time()];
            return ['ok' => true];
        }
        $signals = [];
        foreach ($state['signals'] as $key => $item) {
            if ($item['to'] !== $peer || $item['instance'] !== $instance) continue;
            if (isset($near[$item['from']])) $signals[] = ['from' => $item['from'], 'signal' => $item['signal']];
            unset($state['signals'][$key]);
        }
        return ['available' => true, 'peers' => array_values($near), 'signals' => $signals, 'muted' => $forcedMute,
            'range' => $unlimited && !$unlimitedAware ? VOICE_RANGE_MAX : $range];
    });
    json_response($result, isset($result['error']) ? 400 : 200);
} catch (Throwable $error) {
    error_log('MineDev voice service unavailable');
    json_response(['error' => 'Serviço de voz indisponível.'], 503);
}
