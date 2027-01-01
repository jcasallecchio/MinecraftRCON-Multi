<?php
declare(strict_types=1);

// Called only after the API's login and CSRF checks.
function map_generation_request(string $instance, bool $enqueue): array
{
    if (!preg_match('/^[a-z0-9][a-z0-9_-]{0,31}$/D', $instance) || bedrock_instance_config($instance) === null) {
        throw new InvalidArgumentException('Instância inválida.');
    }
    return with_storage_lock(static function () use ($instance, $enqueue): array {
        $dir = STORAGE_DIR . DIRECTORY_SEPARATOR . 'map-requests';
        if (!is_dir($dir) && $enqueue && !mkdir($dir, 0700, true) && !is_dir($dir)) {
            throw new RuntimeException('Não foi possível criar a fila.');
        }
        $path = $dir . DIRECTORY_SEPARATOR . $instance . '.json';
        $job = is_file($path) ? json_decode((string)file_get_contents($path), true) : null;
        if ($job !== null && (!is_array($job) || !isset($job['id'], $job['status'], $job['requested_at']))) {
            throw new RuntimeException('Registro de geração inválido.');
        }
        if ($enqueue) {
            $busy = is_array($job) && in_array($job['status'], ['queued', 'running'], true);
            $recent = is_array($job) && time() - (int)$job['requested_at'] < 60;
            if (!$busy && !$recent) {
                $job = ['id' => bin2hex(random_bytes(16)), 'status' => 'queued', 'requested_at' => time()];
                $tmp = tempnam($dir, '.request-');
                if ($tmp === false) throw new RuntimeException('Falha ao criar solicitação.');
                try {
                    if (file_put_contents($tmp, json_encode($job, JSON_THROW_ON_ERROR)) === false || !rename($tmp, $path)) {
                        throw new RuntimeException('Falha ao gravar solicitação.');
                    }
                } finally {
                    if (is_file($tmp)) unlink($tmp);
                }
            }
        }
        return ['instance_id' => $instance, 'job' => $job];
    });
}
