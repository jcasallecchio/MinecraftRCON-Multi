<?php
declare(strict_types=1);
require dirname(__DIR__) . '/voice_lib.php';
function check(bool $condition, string $message): void {
    if (!$condition) throw new RuntimeException($message);
}
$a = ['dimension' => 0, 'x' => 0, 'y' => 0, 'z' => 0];
$b = ['dimension' => 0, 'x' => 3, 'y' => 4, 'z' => 0];
check(voice_distance($a, $b) === 5.0, 'distance');
$b['dimension'] = 1;
check(voice_distance($a, $b) === null, 'dimension isolation');
check(voice_distance(null, $b) === null, 'missing position');
$snapshot = ['available' => true, 'sampled_epoch' => time(), 'players' => [['name' => 'Player', 'position' => $a]]];
check(voice_position($snapshot, 'player') === $a, 'online position');
$snapshot['sampled_epoch'] -= 60;
check(voice_position($snapshot, 'Player') === null, 'stale position');
echo "Voice tests passed\n";
