import { system, world, CommandPermissionLevel, CustomCommandStatus, Player } from '@minecraft/server';

world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  if (initialSpawn) {
    try { player.removeTag('minedev_voice_request'); } catch { /* Player left. */ }
  }
});

system.beforeEvents.startup.subscribe(({ customCommandRegistry }) => {
  customCommandRegistry.registerCommand({
    name: 'm:voz',
    description: 'Solicitar código privado de voz do MineDev',
    permissionLevel: CommandPermissionLevel.Any,
    cheatsRequired: false
  }, (origin) => {
    const player = origin.sourceEntity;
    if (!(player instanceof Player)) return { status: CustomCommandStatus.Failure };
    system.run(() => {
      try {
        player.addTag('minedev_voice_request');
        player.sendMessage('MineDev: solicitação de voz recebida. Aguarde o código privado.');
      } catch { /* Player may have disconnected. */ }
    });
    return { status: CustomCommandStatus.Success };
  });
});
