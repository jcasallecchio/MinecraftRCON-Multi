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
    return array_slice(read_jsonl(terminal_history_name($instance)), -200);
}

function terminal_history_record(string $instance, string $command): void
{
    $name = terminal_history_name($instance);
    with_storage_lock(function () use ($name, $command): void {
        $records = read_jsonl_unlocked($name);
        $records[] = ['command' => $command, 'created_at' => time()];
        replace_jsonl_unlocked($name, array_slice($records, -200));
    });
}
