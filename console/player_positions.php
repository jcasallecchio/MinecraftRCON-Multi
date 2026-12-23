<?php
declare(strict_types=1);

function player_positions_snapshot(string $instanceId): array
{
    if (!preg_match('/^[a-z0-9][a-z0-9_-]{0,31}$/D', $instanceId) || bedrock_instance_config($instanceId) === null) {
        throw new InvalidArgumentException('Invalid instance');
    }
    $cachePath = STORAGE_DIR . DIRECTORY_SEPARATOR . 'map-players-' . $instanceId . '.json';
    $lockPath = STORAGE_DIR . DIRECTORY_SEPARATOR . 'map-players-' . $instanceId . '.lock';
    $lock = fopen($lockPath, 'c');
    if ($lock === false || !flock($lock, LOCK_EX)) {
        if (is_resource($lock)) fclose($lock);
        throw new RuntimeException('Player position cache unavailable');
    }
    try {
        $cached = is_file($cachePath) ? json_decode((string)file_get_contents($cachePath), true) : null;
        $now = time();
        if (is_array($cached) && ($cached['schema_version'] ?? null) === 2 && ($cached['instance_id'] ?? null) === $instanceId &&
            isset($cached['sampled_epoch'], $cached['refresh_seconds']) &&
            is_int($cached['sampled_epoch']) && is_int($cached['refresh_seconds']) &&
            $now >= $cached['sampled_epoch'] && $now - $cached['sampled_epoch'] < $cached['refresh_seconds']) {
            $snapshot = $cached;
        } else {
            $telemetry = bedrock_request('/api/v1/telemetry', 'GET', null, $instanceId);
            $players = $telemetry['data']['players'] ?? [];
            $names = is_array($players['names'] ?? null) ? array_values(array_filter($players['names'], 'is_string')) : [];
            $onlineCount = (int)($players['online_count'] ?? 0);
            $ready = $telemetry['ok'] && ($telemetry['data']['server']['status'] ?? null) === 'running' &&
                ($players['stale'] ?? true) === false && $onlineCount >= 0 && $onlineCount <= 100 &&
                count($names) === $onlineCount && count(array_unique(array_map('strtolower', $names))) === $onlineCount;
            $refreshSeconds = $ready ? max(6, min(30, 3 * max(1, $onlineCount))) : 5;
            $located = [];
            if ($ready) {
                foreach ($names as $name) {
                    $position = null;
                    $command = querytarget_command($name);
                    if ($command !== null) {
                        $result = bedrock_request('/api/v1/commands', 'POST', ['command' => $command], $instanceId);
                        if ($result['ok'] && !empty($result['data']['sent']) && is_array($result['data']['console_output'] ?? null)) {
                            $position = parse_querytarget_position($result['data']['console_output']);
                        }
                    }
                    $located[] = [
                        'name' => $name,
                        'position' => $position,
                        'block' => $position !== null ? querytarget_block_position($position) : null,
                    ];
                }
            }
            $snapshot = [
                'schema_version' => 2,
                'instance_id' => $instanceId,
                'available' => $ready,
                'online_count' => $ready ? $onlineCount : null,
                'players' => $located,
                'sampled_at' => gmdate('c'),
                'sampled_epoch' => time(),
                'refresh_seconds' => $refreshSeconds,
                'source' => 'querytarget',
            ];
            $temporary = $cachePath . '.' . bin2hex(random_bytes(6)) . '.tmp';
            if (file_put_contents($temporary, json_encode($snapshot, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), LOCK_EX) !== false) {
                if (!rename($temporary, $cachePath)) @unlink($temporary);
            }
            if (is_file($temporary)) @unlink($temporary);
        }
    } finally {
        flock($lock, LOCK_UN);
        fclose($lock);
    }
    return $snapshot;
}
