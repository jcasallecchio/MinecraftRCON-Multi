# MineDev Mapas

Aplicativo local para Home Assistant OS amd64. O primeiro início gera os mapas pendentes. A partir daí executa diariamente às 04:00 no fuso do Home Assistant, configurável em hora (HH:MM). Recupera o último ciclo pendente ao iniciar. Confira a data em storage/maps/{id}/map-info.json e os logs do aplicativo.

Copie esta pasta para /addons/minedev_maps, recarregue a loja local, instale MineDev Mapas, habilite o início automático e inicie. O build baixa o uNmINeD CLI Linux x64 do fornecedor e verifica o SHA-256. Se o pacote dev mudar, valide a nova versão e atualize URL, hash e versão antes de reconstruir. Para suspender, pare apenas MineDev Mapas e desative seu início automático.

- Origem em /share/minecraftRCON-Multi/instances, colinas/worlds/colinas, main/worlds/Abydos e skyblock/worlds/SkyBlock. Para outros mundos, ajuste WORLDS em maps.py e reconstrua.
- Destino em /share/htdocs/minedev/storage/maps, com scripts da pasta assets e marcadores em storage/map-overlays. A camada de seed tem ciclo próprio.
- Compara o conteúdo dos arquivos do mundo com a cópia antes e depois da leitura. O renderizador só abre a cópia temporária. Essa verificação serve para visualização e não substitui backup de recuperação do Bedrock.
- Em caso de falha, consulte o log. Nova tentativa após 15 minutos. A publicação usa troca atômica de diretórios e guarda uma versão anterior em .daily-backup-{id}. Evite executar o gerador manual simultaneamente.

A validação usa level-name em server.properties para identificar a pasta. O título interno em levelname.txt pode ser diferente.

No MineDev, Gerar mapa solicita uma nova cópia validada e renderização ao complemento. O botão de recarga ao lado apenas abre o último mapa publicado. A fila privada storage/map-requests é consultada a cada 5 segundos quando o gerador está livre. A geração não reinicia o jogo.


## Agenda configurável

No MineDev, abra **Agenda de snapshots** na barra lateral, após Histórico.
A configuração é global para Abydos, Colinas e SkyBlock. O padrão é verificar
a cada 60 minutos e pular mundos sem alterações. Os intervalos disponíveis são
15 e 30 minutos, 1, 2, 6 e 24 horas. A geração ocorre sequencialmente com
prioridade reduzida no Home Assistant. Desabilitar a agenda não desabilita
**Gerar mapa** manual.

A detecção usa nomes, tamanhos e horários de modificação dos arquivos do
LevelDB e de level.dat. Quando não consegue confirmar a assinatura, o worker
gera o mapa. O snapshot continua passando pela validação de conteúdo existente.
A opção antiga `hora` do complemento é mantida para compatibilidade e deixa
de controlar a agenda a partir da versão 1.2.
