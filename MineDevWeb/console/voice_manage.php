<?php
declare(strict_types=1);
require __DIR__ . '/bootstrap.php';
require __DIR__ . '/voice_lib.php';
require __DIR__ . '/map_players.php';
require __DIR__ . '/player_positions.php';
require_login();
header('Cache-Control: no-store');
$input = [];
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $input = json_decode((string)file_get_contents('php://input', false, null, 0, 4096), true);
    if (!is_array($input) || !csrf_valid($input)) json_response(['error'=>'Sessão inválida'], 403);
} elseif ($_SERVER['REQUEST_METHOD'] !== 'GET') json_response(['error'=>'Método inválido'], 405);
try {
    $rows = voice_state(static function (array &$state) use ($input): array {
        if ($input) {
            $id = $input['id'] ?? '';
            if (!is_string($id) || !preg_match('/^[a-f0-9]{64}$/D', $id) || !isset($state['devices'][$id]))
                throw new InvalidArgumentException('Vínculo inválido');
            if (($input['action'] ?? '') === 'unlink') {
                unset($state['devices'][$id]);
                foreach ($state['peers'] as $key=>$peer) if (($peer['device'] ?? null)===$id) unset($state['peers'][$key]);
            } elseif (($input['action'] ?? '') === 'mute') {
                $state['devices'][$id]['muted'] = (bool)($input['muted'] ?? true);
            } else throw new InvalidArgumentException('Ação inválida');
        }
        $rows=[];
        $snapshots=[];
        foreach ($state['devices'] as $id=>$device) {
            $instance=$device['instance'];
            if (!isset($snapshots[$instance])) $snapshots[$instance]=player_positions_snapshot($instance);
            $active=null;
            foreach ($state['peers'] as $peer) if (($peer['device'] ?? null)===$id) $active=$peer;
            $rows[]=['id'=>$id,'name'=>$device['name'],'instance'=>$device['instance'],
                'linked'=>$device['linked'] ?? null,'lastAccess'=>$device['lastAccess'] ?? null,
                'world'=>bedrock_instance_config($device['instance'])['name'] ?? $device['instance'],
                'present'=>voice_position($snapshots[$instance],$device['name'])!==null,
                'started'=>$active['started'] ?? null,
                'online'=>$active!==null,'muted'=>(bool)($device['muted'] ?? false),
                'speaking'=>$active!==null && (int)($active['speakingUntil'] ?? 0)>time()];
        }
        return $rows;
    });
    json_response(['devices'=>$rows]);
} catch (InvalidArgumentException $e) { json_response(['error'=>$e->getMessage()], 400); }
catch (Throwable $e) { json_response(['error'=>'Serviço indisponível'], 503); }
