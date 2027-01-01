<?php
declare(strict_types=1);
require __DIR__ . '/bootstrap.php';
require_login();
header('Cache-Control: no-store');
$path = STORAGE_DIR . DIRECTORY_SEPARATOR . 'map-schedule.json';
$defaults = ['enabled' => true, 'interval_minutes' => 60, 'skip_unchanged' => true];
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
try {
    if ($method === 'GET') {
        $settings = with_storage_lock(static function () use ($path, $defaults): array {
            if (!is_file($path)) return $defaults;
            $data = json_decode((string)file_get_contents($path), true, 512, JSON_THROW_ON_ERROR);
            if (!is_array($data)) throw new RuntimeException('Agenda inválida.');
            return $data;
        });
    } elseif ($method === 'POST') {
        $data = json_decode((string)file_get_contents('php://input'), true);
        if (!is_array($data)) json_response(['error' => ['message' => 'Dados inválidos.']], 400);
        require_csrf($data);
        if (!is_bool($data['enabled'] ?? null) || !is_bool($data['skip_unchanged'] ?? null) ||
            !in_array($data['interval_minutes'] ?? null, [15, 30, 60, 120, 360, 1440], true)) {
            json_response(['error' => ['message' => 'Intervalo ou opções inválidos.']], 400);
        }
        $settings = ['enabled' => $data['enabled'], 'interval_minutes' => $data['interval_minutes'],
            'skip_unchanged' => $data['skip_unchanged']];
        with_storage_lock(static function () use ($path, $settings): void {
            $tmp = tempnam(STORAGE_DIR, '.schedule-');
            if ($tmp === false) throw new RuntimeException('Falha ao salvar agenda.');
            try {
                if (file_put_contents($tmp, json_encode($settings, JSON_THROW_ON_ERROR)) === false || !rename($tmp, $path))
                    throw new RuntimeException('Falha ao salvar agenda.');
            } finally { if (is_file($tmp)) unlink($tmp); }
        });
    } else {
        header('Allow: GET, POST');
        json_response(['error' => ['message' => 'Método inválido.']], 405);
    }
    json_response(['settings' => $settings]);
} catch (Throwable $error) {
    json_response(['error' => ['message' => 'Não foi possível acessar a agenda.']], 503);
}
