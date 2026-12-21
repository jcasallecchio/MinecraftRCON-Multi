<?php
declare(strict_types=1);

function voice_challenge_digest(string $code, string $nonce, string $secret): string
{
    return hash_hmac('sha256', $nonce . ':' . $code, $secret);
}

function voice_challenge_command(string $name, string $code): ?string
{
    if (!preg_match('/^[A-Za-z0-9_ ]{1,16}$/D', $name) || !preg_match('/^\d{8}$/D', $code)) return null;
    return 'tell "' . $name . '" MineDev: codigo de voz ' . $code . ' (valido por 5 minutos)';
}

function voice_public_url(): ?string
{
    $url = getenv('VOICE_PUBLIC_URL') ?: '';
    $parts = parse_url($url);
    if (!$parts || ($parts['scheme'] ?? '') !== 'https' || empty($parts['host']) ||
        isset($parts['user']) || isset($parts['pass']) || isset($parts['query']) || isset($parts['fragment']) ||
        !str_ends_with($parts['path'] ?? '', '/voice.php') || preg_match('/[\s"\x00-\x1f]/', $url)) return null;
    return $url;
}

function voice_link_command(string $name, string $url, string $token): ?string
{
    if (!preg_match('/^[A-Za-z0-9_ ]{1,16}$/D', $name) || !preg_match('/^[a-f0-9]{64}$/D', $token)) return null;
    return 'tell "' . $name . '" MineDev voz: ' . $url . '#join=' . $token;
}

function voice_challenge_valid(array $challenge, string $code, string $secret, int $now): bool
{
    return preg_match('/^\d{8}$/D', $code) === 1 &&
        ($challenge['expires'] ?? 0) >= $now && ($challenge['tries'] ?? 5) < 5 &&
        isset($challenge['nonce'], $challenge['digest']) &&
        hash_equals($challenge['digest'], voice_challenge_digest($code, $challenge['nonce'], $secret));
}
