<?php
declare(strict_types=1);
require __DIR__ . '/bootstrap.php';
require __DIR__ . '/voice_lib.php';
require_login();
header('Cache-Control: no-store');
$input = [];
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $input = json_decode((string)file_get_contents('php://input', false, null, 0, 4096), true);
    if (!is_array($input) || !csrf_valid($input)) json_response(['error'=>'Sessão inválida'], 403);
} elseif ($_SERVER['REQUEST_METHOD'] !== 'GET') json_response(['error'=>'Método inválido'], 405);
session_write_close();
try {
    $result = voice_state(static function (array &$state) use ($input): array {
        if (($input['action'] ?? '') === 'set_range') {
            $instance = $input['instance'] ?? null;
            $range = $input['range'] ?? null;
            if (!is_string($instance) || bedrock_instance_config($instance) === null ||
                !is_int($range) || ($range !== VOICE_RANGE_UNLIMITED && ($range < VOICE_RANGE_MIN || $range > VOICE_RANGE_MAX))) {
                throw new InvalidArgumentException('Informe um alcance entre 10 e 200 blocos ou sem limite.');
            }
            $state['ranges'][$instance] = $range;
        } elseif ($input) {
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
        foreach ($state['devices'] as $id=>$device) {
            $active=null;
            foreach ($state['peers'] as $peer) if (($peer['device'] ?? null)===$id) $active=$peer;
            $rows[]=['id'=>$id,'name'=>$device['name'],'instance'=>$device['instance'],
                'linked'=>$device['linked'] ?? null,'lastAccess'=>$device['lastAccess'] ?? null,
                'world'=>bedrock_instance_config($device['instance'])['name'] ?? $device['instance'],
                'platform'=>$active['platform'] ?? $device['platform'] ?? null,
                'present'=>false,
                'started'=>$active['started'] ?? null,
                'online'=>$active!==null,'muted'=>(bool)($device['muted'] ?? false),
                'speaking'=>$active!==null && (int)($active['speakingUntil'] ?? 0)>time()];
        }
        $worlds = [];
        foreach (bedrock_instance_public_list() as $world) {
            $worlds[] = $world + ['range' => voice_range($state, $world['id'])];
        }
        return ['devices' => $rows, 'worlds' => $worlds];
    });
    $rows = $result['devices'];
    // Never hold the voice signaling lock while querying Bedrock.
    if (!$input) {
        foreach (bedrock_instance_public_list() as $world) {
            $instance=$world['id'];
            $cache=STORAGE_DIR . '/map-players-' . $instance . '.json';
            $snapshot=is_file($cache) ? json_decode((string)file_get_contents($cache),true) : null;
            if (!empty($snapshot['available']) && ($snapshot['instance_id'] ?? '')===$instance &&
                time()-($snapshot['sampled_epoch'] ?? 0)<6) {
                $names=array_column($snapshot['players'] ?? [],'name');
            } else {
                $telemetry=bedrock_request('/api/v1/telemetry','GET',null,$instance);
                $players=$telemetry['data']['players'] ?? [];
                $names=$telemetry['ok'] && ($players['stale'] ?? true)===false ? ($players['names'] ?? []) : [];
            }
            $present=[];
            foreach ($names as $name) if (is_string($name) && $name!=='') $present[strtolower($name)]=$name;
            $unlinked=$present;
            foreach ($rows as $i=>$row) {
                if ($row['instance']!==$instance) continue;
                $key=strtolower($row['name']);
                $rows[$i]['present']=isset($present[$key]);
                unset($unlinked[$key]);
            }
            foreach ($unlinked as $name) {
                $rows[]=['id'=>null,'name'=>$name,'instance'=>$instance,'world'=>$world['name'],'platform'=>null,
                    'linked'=>null,'lastAccess'=>null,'started'=>null,'present'=>true,
                    'online'=>false,'muted'=>false,'speaking'=>false];
            }
        }
    }
    json_response(['devices'=>$rows,'worlds'=>$result['worlds']]);
} catch (InvalidArgumentException $e) { json_response(['error'=>$e->getMessage()], 400); }
catch (Throwable $e) { json_response(['error'=>'Serviço indisponível'], 503); }
