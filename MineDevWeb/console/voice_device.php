<?php
declare(strict_types=1);

const VOICE_DEVICE_COOKIE = '__Host-MineDevVoice';
const VOICE_DEVICE_LIFETIME = 31536000;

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
