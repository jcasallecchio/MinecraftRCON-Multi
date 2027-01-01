<?php
declare(strict_types=1);

// Call only after validating the instance against the configured instances.
function terminal_history_name(string $instance): string
{
    if (!preg_match('/^[a-z0-9][a-z0-9_-]{0,31}$/', $instance) || bedrock_instance_config($instance) === null) {
        throw new InvalidArgumentException('Instância inválida.');
    }
    return 'terminal-commands-' . $instance . '.jsonl';
}

function terminal_history_read(string $instance): array
{
    $name = terminal_history_name($instance);
    return with_storage_lock(function () use ($name): array {
        $records = array_slice(read_jsonl_unlocked($name), -200);
        if (!array_filter($records, static fn($r) => !isset($r['id']) && !isset($r['result_at']))) return $records;

        // Older terminal entries have no audit ID. Recover only unambiguous
        // one-to-one matches across every configured instance.
        $legacy = [];
        foreach (array_keys(bedrock_instance_configs()) as $instance) {
            foreach (read_jsonl_unlocked(terminal_history_name($instance)) as $row) {
                if (isset($row['id'])) continue;
                $legacy[] = $row;
            }
        }
        $events = [];
        foreach (read_jsonl_unlocked('audit-events.jsonl') as $event) {
            if (($event['event_type'] ?? '') !== 'command' || !in_array($event['status'] ?? '', ['sent', 'failed'], true)) continue;
            if (!is_string($event['detail'] ?? null) || $event['detail'] === '') continue;
            $events[(string)($event['command'] ?? '')][] = $event;
        }
        $matches = static function (array $row, array $event): bool {
            $command = ltrim((string)($row['command'] ?? ''), '/');
            $delta = (int)($event['created_at'] ?? 0) - (int)($row['created_at'] ?? 0);
            return $command !== '' && $command === (string)($event['command'] ?? '') && $delta >= 0 && $delta <= 60;
        };
        $changed = false;
        foreach ($records as &$row) {
            if (isset($row['id']) || isset($row['result_at'])) continue;
            $command = ltrim((string)($row['command'] ?? ''), '/');
            $candidates = array_values(array_filter($events[$command] ?? [], fn($e) => $matches($row, $e)));
            if (count($candidates) !== 1) continue;
            $event = $candidates[0];
            $owners = array_filter($legacy, fn($r) => $matches($r, $event));
            if (count($owners) !== 1) continue;
            $row['result_at'] = (int)$event['created_at'];
            $row['output'] = explode("\n", (string)$event['detail']);
            $row['failed'] = ($event['status'] ?? '') === 'failed';
            $changed = true;
        }
        unset($row);
        if ($changed) replace_jsonl_unlocked($name, $records);
        return $records;
    });
}

function terminal_history_record(string $instance, string $command): string
{
    $name = terminal_history_name($instance);
    $id = bin2hex(random_bytes(16));
    with_storage_lock(function () use ($name, $command, $id): void {
        $records = read_jsonl_unlocked($name);
        $records[] = ['id' => $id, 'command' => $command, 'created_at' => time()];
        replace_jsonl_unlocked($name, array_slice($records, -200));
    });
    return $id;
}

function terminal_history_complete(string $instance, string $id, array $lines, string $message, bool $confirmed, bool $failed = false): void
{
    $name = terminal_history_name($instance);
    // Bound storage while keeping UTF-8 valid when the mbstring extension is absent.
    $remaining = 12000;
    $clip = static function (string $text, int $limit): string {
        if (function_exists('mb_substr')) return mb_substr($text, 0, $limit, 'UTF-8');
        $text = substr($text, 0, $limit);
        while ($text !== '' && !preg_match('//u', $text)) $text = substr($text, 0, -1);
        return $text;
    };
    $output = [];
    $truncated = false;
    foreach ($lines as $line) {
        if (!is_scalar($line)) continue;
        if ($remaining <= 0 || count($output) >= 100) { $truncated = true; break; }
        $line = (string)$line;
        $part = $clip($line, $remaining);
        if ($part !== $line) $truncated = true;
        $output[] = $part;
        $remaining -= max(1, function_exists('mb_strlen') ? mb_strlen($part, 'UTF-8') : strlen($part));
    }
    with_storage_lock(function () use ($name, $id, $output, $message, $confirmed, $failed, $truncated, $clip): void {
        $records = read_jsonl_unlocked($name);
        foreach ($records as &$record) {
            if (($record['id'] ?? '') !== $id) continue;
            $record['result_at'] = time();
            $record['output'] = $output;
            $record['message'] = $clip($message, 2000);
            $record['confirmed'] = $confirmed;
            $record['failed'] = $failed;
            $record['truncated'] = $truncated;
            unset($record);
            replace_jsonl_unlocked($name, $records);
            return;
        }
        unset($record);
    });
}
