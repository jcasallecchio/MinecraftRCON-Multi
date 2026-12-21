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
require dirname(__DIR__) . '/voice_challenge.php';
$challenge = ['nonce' => 'test', 'digest' => voice_challenge_digest('12345678', 'test', 'secret'), 'expires' => 200, 'tries' => 0];
check(voice_challenge_valid($challenge, '12345678', 'secret', 100), 'valid code');
check(!voice_challenge_valid($challenge, '12345679', 'secret', 100), 'wrong code');
check(!voice_challenge_valid($challenge, '12345678', 'secret', 201), 'expired code');
$challenge['tries'] = 5;
check(!voice_challenge_valid($challenge, '12345678', 'secret', 100), 'attempt limit');
check(voice_challenge_command('@a', '12345678') === null, 'selector rejected');
check(voice_challenge_command('Player', '12345678') !== null, 'private tell');
echo "Voice tests passed\n";
