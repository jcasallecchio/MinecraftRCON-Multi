<?php
declare(strict_types=1);
require __DIR__ . '/bootstrap.php';
require __DIR__ . '/voice_lib.php';
require_login();
header('Cache-Control: no-store');
if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(['error'=>'Método inválido'], 405);
$input=json_decode((string)file_get_contents('php://input', false, null, 0, 20000), true);
if (!is_array($input) || !csrf_valid($input)) json_response(['error'=>'Sessão inválida'], 403);
$owner=hash('sha256', session_id());
session_write_close();
try {
    $result=voice_state(static function(array &$state) use ($input,$owner): array {
        $action=$input['action'] ?? '';
        if ($action==='start') {
            $device=$input['id'] ?? '';
            $target=null;
            foreach ($state['peers'] as $id=>$peer) if (($peer['device'] ?? null)===$device) $target=$id;
            if (!$target) throw new InvalidArgumentException('Jogador sem sessão de voz ativa.');
            foreach ($state['monitors'] as $id=>$m) if ($m['owner']===$owner) unset($state['monitors'][$id]);
            $id='!' . bin2hex(random_bytes(16));
            $state['monitors'][$id]=['owner'=>$owner,'target'=>$target,'seen'=>time()];
            return ['id'=>$id,'iceServers'=>voice_ice_servers($id)];
        }
        $id=$input['monitor'] ?? '';
        $m=$state['monitors'][$id] ?? null;
        if (!$m || $m['owner']!==$owner) throw new InvalidArgumentException('Escuta expirada.');
        if ($action==='stop') { unset($state['monitors'][$id]); return ['ok'=>true]; }
        if (!isset($state['peers'][$m['target']])) {
            unset($state['monitors'][$id]);
            throw new InvalidArgumentException('Jogador desconectado.');
        }
        $state['monitors'][$id]['seen']=time();
        if ($action==='signal') {
            $signal=$input['signal'] ?? null;
            if (!is_array($signal) || !in_array($signal['type'] ?? '', ['offer','ice'], true)
                || strlen(json_encode($signal, JSON_THROW_ON_ERROR))>16000 || count($state['signals'])>=200)
                throw new InvalidArgumentException('Sinal inválido.');
            $state['signals'][]=['from'=>$id,'to'=>$m['target'],'instance'=>$state['peers'][$m['target']]['instance'],
                'signal'=>$signal,'time'=>time()];
            return ['ok'=>true];
        }
        if ($action!=='poll') throw new InvalidArgumentException('Ação inválida.');
        $signals=[];
        foreach ($state['signals'] as $key=>$signal) if ($signal['to']===$id && $signal['from']===$m['target']) {
            $signals[]=$signal['signal']; unset($state['signals'][$key]);
        }
        return ['signals'=>$signals];
    });
    json_response($result);
} catch (InvalidArgumentException $e) { json_response(['error'=>$e->getMessage()], 400); }
catch (Throwable $e) { json_response(['error'=>'Escuta indisponível.'], 503); }
