<?php
declare(strict_types=1);

const VOICE_DEVICE_COOKIE = '__Host-MineDevVoice';
const VOICE_DEVICE_LIFETIME = 31536000;

// Store only the device class, never the full user agent.
function voice_client_platform(string $userAgent): ?string
{
    if (preg_match('/Android|Dalvik|iPhone|iPad|iPod|Mobile/i', $userAgent)) return 'mobile';
    if (preg_match('/Windows NT|Macintosh|X11|CrOS|Linux x86|Linux i[3-6]86/i', $userAgent)) return 'desktop';
    return null;
}

function voice_device_hash(): ?string
{
    $token = $_COOKIE[VOICE_DEVICE_COOKIE] ?? '';
    return is_string($token) && preg_match('/^[a-f0-9]{64}$/D', $token) ? hash('sha256', $token) : null;
}

function voice_device_cookie(string $token, int $expires): void
{
    setcookie(VOICE_DEVICE_COOKIE, $token, [
        'expires' => $expires, 'path' => '/', 'secure' => true, 'httponly' => true, 'samesite' => 'Strict'
    ]);
}

function voice_profile(array $identity): array
{
    return [
        'name' => $identity['name'],
        'world' => bedrock_instance_config($identity['instance'])['name'] ?? $identity['instance'],
        'linked' => $identity['linked'] ?? null,
        'expires' => $identity['expires'],
    ];
}

// Resolve only the identity already proven by /voz. Never accept a world or
// Gamertag supplied by the device. Ambiguous or unavailable samples cannot move it.
function voice_current_instance(string $name, callable $snapshotFor): ?string
{
    $matches = [];
    foreach (bedrock_instance_public_list() as $instance) {
        $id = $instance['id'];
        try {
            $snapshot = $snapshotFor($id);
            if (voice_position($snapshot, $name) !== null) $matches[] = $id;
        } catch (Throwable $error) {
            // An unavailable instance must not prevent checking the others.
        }
    }
    return count($matches) === 1 ? $matches[0] : null;
}

function voice_refresh_identity(array $identity): array
{
    try {
        if (voice_position(player_positions_snapshot($identity['instance']), $identity['name']) !== null)
            return $identity;
    } catch (Throwable $error) {
        // The previous instance may be offline.
    }
    $id = voice_current_instance($identity['name'], 'player_positions_snapshot');
    if ($id === null || $id === $identity['instance']) return $identity;
    $hash = $identity['device'] ?? null;
    if ($hash === null) return $identity;
    $updated = voice_state(static function (array &$state) use ($hash, $identity, $id): bool {
        if (!isset($state['devices'][$hash]) ||
            $state['devices'][$hash]['name'] !== $identity['name']) return false;
        $state['devices'][$hash]['instance'] = $id;
        return true;
    });
    if ($updated) $identity['instance'] = $id;
    return $identity;
}

function voice_connect(array $identity): never
{
    $peer = bin2hex(random_bytes(16));
    voice_state(static function (array &$state) use ($identity, $peer): void {
        foreach ($state['peers'] as $id => $other) {
            if ($other['instance'] === $identity['instance'] && strcasecmp($other['name'], $identity['name']) === 0)
                unset($state['peers'][$id]);
        }
        $state['peers'][$peer] = $identity + ['seen' => time(), 'started' => time()];
    });
    session_regenerate_id(true);
    $_SESSION['voice'] = $identity + ['peer' => $peer, 'iceVersion' => voice_ice_version()];
    session_write_close();
    json_response(voice_profile($identity) + ['ok' => true, 'peer' => $peer, 'iceServers' => voice_ice_servers($peer)]);
}
