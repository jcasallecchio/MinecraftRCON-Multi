<?php
declare(strict_types=1);

// All state is private to the web server. No audio is stored here.
function voice_state(callable $callback): mixed
{
    $path = STORAGE_DIR . DIRECTORY_SEPARATOR . 'voice-state.json';
    $lock = fopen($path . '.lock', 'c');
    if (!$lock || !flock($lock, LOCK_EX)) throw new RuntimeException('Voice storage unavailable');
    try {
        $state = is_file($path) ? json_decode((string)file_get_contents($path), true) : [];
        if (!is_array($state)) throw new RuntimeException('Invalid voice storage');
        $state += ['invites' => [], 'peers' => [], 'signals' => [], 'attempts' => [], 'links' => [], 'devices' => [], 'monitors' => [], 'ranges' => []];
        $now = time();
        foreach ($state['invites'] as $id => $item) if ($item['expires'] < $now) unset($state['invites'][$id]);
        foreach ($state['links'] as $id => $item) if ($item['expires'] < $now) unset($state['links'][$id]);
        foreach ($state['devices'] as $id => $item) if ($item['expires'] < $now) unset($state['devices'][$id]);
        foreach ($state['peers'] as $id => $item) if ($item['seen'] < $now - 35) unset($state['peers'][$id]);
        foreach ($state['monitors'] as $id => $item) if ($item['seen'] < $now - 15) unset($state['monitors'][$id]);
        foreach ($state['signals'] as $id => $item) if ($item['time'] < $now - 30) unset($state['signals'][$id]);
        foreach ($state['attempts'] as $id => $item) if ($item['time'] < $now - 300) unset($state['attempts'][$id]);
        $result = $callback($state);
        $tmp = $path . '.' . bin2hex(random_bytes(8)) . '.tmp';
        if (file_put_contents($tmp, json_encode($state, JSON_THROW_ON_ERROR), LOCK_EX) === false) throw new RuntimeException('Voice write failed');
        chmod($tmp, 0600);
        if (!rename($tmp, $path)) { @unlink($tmp); throw new RuntimeException('Voice write failed'); }
        return $result;
    } finally {
        flock($lock, LOCK_UN);
        fclose($lock);
    }
}

const VOICE_RANGE_DEFAULT = 40;
const VOICE_RANGE_MIN = 10;
const VOICE_RANGE_MAX = 200;
const VOICE_RANGE_UNLIMITED = 0;

function voice_range(array $state, string $instance): int
{
    $range = $state['ranges'][$instance] ?? VOICE_RANGE_DEFAULT;
    return is_int($range) && ($range === VOICE_RANGE_UNLIMITED || ($range >= VOICE_RANGE_MIN && $range <= VOICE_RANGE_MAX))
        ? $range : VOICE_RANGE_DEFAULT;
}

function voice_position(array $snapshot, string $name): ?array
{
    if (empty($snapshot['available']) || time() - (int)($snapshot['sampled_epoch'] ?? 0) > 35) return null;
    foreach ($snapshot['players'] ?? [] as $player) {
        if (strcasecmp((string)$player['name'], $name) === 0 && is_array($player['position'] ?? null)) return $player['position'];
    }
    return null;
}

function voice_distance(?array $a, ?array $b): ?float
{
    if (!$a || !$b || $a['dimension'] !== $b['dimension']) return null;
    return sqrt(($a['x'] - $b['x']) ** 2 + ($a['y'] - $b['y']) ** 2 + ($a['z'] - $b['z']) ** 2);
}

function voice_ice_version(): string
{
    return hash('sha256', json_encode([getenv('VOICE_STUN_URL'),getenv('VOICE_TURN_URL'),
        (bool)getenv('VOICE_TURN_SECRET')],JSON_THROW_ON_ERROR));
}

function voice_ice_servers(string $peer): array
{
    $servers = [];
    $stun = getenv('VOICE_STUN_URL') ?: '';
    if (str_starts_with($stun, 'stun:') || str_starts_with($stun, 'stuns:')) $servers[] = ['urls' => $stun];
    $turn = getenv('VOICE_TURN_URL') ?: '';
    $secret = getenv('VOICE_TURN_SECRET') ?: '';
    if ($secret !== '' && (str_starts_with($turn, 'turn:') || str_starts_with($turn, 'turns:'))) {
        $username = (time() + 3600) . ':' . $peer;
        $urls = [$turn];
        if (str_starts_with($turn, 'turn:') && !str_contains($turn, '?')) {
            $urls = [$turn.'?transport=udp', $turn.'?transport=tcp'];
        }
        foreach ($urls as $url) {
            $servers[] = ['urls' => $url, 'username' => $username,
                'credential' => base64_encode(hash_hmac('sha1', $username, $secret, true))];
        }
    }
    return $servers;
}
