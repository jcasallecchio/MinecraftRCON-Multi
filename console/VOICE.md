# Voz por proximidade no MineDev

O MineChat integra jogadores Minecraft Bedrock no Android, Windows e navegador. O áudio via WebRTC acompanha os jogadores do mesmo mundo e dimensão, respeitando o alcance configurado pelo administrador.

## 1. Preparar o servidor

1. Instale [MinecraftRCON Multi 0.4.5 ou superior](https://github.com/jcasallecchio/MinecraftRCON-Multi/blob/main/MinecraftRCON/DOCS.md) e [MineDev Web 0.1.7 ou superior](https://github.com/jcasallecchio/MinecraftRCON-Multi/blob/main/MineDevWeb/DOCS.md). Na hospedagem manual, publique todos os arquivos de `MineDevWeb/console/` conforme o [guia de hospedagem](https://github.com/jcasallecchio/MinecraftRCON-Multi/blob/main/docs/hospedagem-minedev.md).
2. Configure as instâncias e o token da API RCON no `.env` do MineDev. O PHP precisa de cURL, acesso à API por rede local e escrita em `storage/`. O behavior pack de voz é instalado pelo MinecraftRCON Multi e registra `/m:voz` (ou `/voz`, conforme o registro do comando). O servidor precisa de `online-mode=true`. O pack preserva os pacotes existentes. Faça backup do mundo antes de alterar behavior packs.
3. Sirva o console por HTTPS com certificado válido. As rotas `voice_api.php`, `voice.php`, `voice_desktop.php` e os canais de distribuição dos aplicativos precisam ser acessíveis ao jogador. Não exija o login administrativo nesses caminhos nem exponha as portas RCON à internet. O painel administrativo continua protegido pela sessão do MineDev.
4. Para redes diferentes, instale [MineChat TURN](https://github.com/jcasallecchio/MinecraftRCON-Multi/blob/main/MineChatTurn/README.md) ou use um TURN compatível. Configure `VOICE_STUN_URL`, `VOICE_TURN_URL` e `VOICE_TURN_SECRET` no `.env` privado do MineDev. A chave precisa corresponder ao serviço TURN, sem aparecer no APK, na página ou no Git. As credenciais temporárias são geradas para sessões autorizadas.

Exemplo de configuração, substituindo o domínio e o segredo pelos seus valores.

~~~ini
VOICE_STUN_URL=stun:voz.example.org:3478
VOICE_TURN_URL=turn:voz.example.org:3478
VOICE_TURN_SECRET=SEU_SEGREDO_PRIVADO
~~~

Para a solução MineChat TURN do repositório, encaminhe 3478/TCP e UDP e 29000–29019/UDP conforme o [guia específico](https://github.com/jcasallecchio/MinecraftRCON-Multi/blob/main/MineChatTurn/README.md). Utilize DNS direcionado ao IP público; se houver Cloudflare, mantenha o endereço do TURN em DNS-only. Redes com CGNAT ou NAT restritivo podem exigir outro retransmissor acessível. O túnel HTTP do site MineDev continua separado do tráfego UDP de voz.

## 2. Instalar os clientes

- [MineChat Android](https://github.com/jcasallecchio/MinecraftRCON-Multi/blob/main/MineChat/README.md) — APK, permissões, ícone flutuante, vinculação, compilação e atualização.
- [MineChat Desktop](https://github.com/jcasallecchio/MinecraftRCON-Multi/blob/main/MineChatDesktop/README.md) — EXE portátil, requisitos do Windows, dispositivos, atualização e publicação.
- Navegador — acesse `/minedev/voice.php` por HTTPS, informe o código privado e permita o microfone. O navegador pode suspender áudio em segundo plano no celular; para jogar continuamente use o aplicativo Android ou Desktop.

Os executáveis publicados no servidor de JCasallecchio já apontam para esse servidor. Administradores de uma instalação própria devem ajustar os endereços no código-fonte e publicar seus próprios aplicativos, conforme os guias. Os downloads e manifestos permanecem em subpastas da hospedagem MineDev e não fazem parte do add-on compilado.

## 3. Vincular e conversar

1. Entre no mundo Bedrock e execute `/m:voz` no jogo.
2. Digite o código recebido no cliente. O código privado de dez dígitos expira em cinco minutos e só pode ser usado uma vez. Cada dispositivo precisa de um código próprio.
3. Ative a voz e entre no alcance do outro jogador. O aplicativo acompanha a posição da Gamertag, não o dispositivo em que o Minecraft está rodando.

O vínculo tem validade renovável de um ano. Ao trocar de instância, o MineDev localiza a Gamertag online e ajusta a sessão automaticamente quando existe uma correspondência única. Se não houver posição válida, a transmissão fica suspensa. A posição é obtida por `querytarget` e amostrada periodicamente. A sessão de voz mais recente substitui a anterior para a mesma Gamertag no mesmo mundo.

## 4. Administração

No MineDev, abra **Chat por Voz**. O botão circular flutuante abre o formulário de alcance. Selecione o mundo, defina um valor entre 10 e 200 blocos e salve. O padrão é 40, independente para cada instância. A mudança entra em vigor nas próximas consultas, sem reiniciar o Bedrock.

A tabela mostra Gamertag, mundo, plataforma (Mobile/Desktop), status de áudio, presença no jogo, último acesso, tempo de sessão e vínculo. Os ícones permitem silenciar, escutar uma sessão autorizada e desvincular um dispositivo. A classe do dispositivo é identificada na próxima comunicação do cliente; vínculos antigos sem informação exibem um traço. Use a escuta administrativa de forma transparente e respeite a privacidade dos jogadores.

A voz é cifrada, transmitida diretamente entre pares ou via TURN. O MineDev mantém o estado temporário da sessão e métricas de conexão, sem gravar o áudio. A proximidade é aplicada pelo servidor de sinalização e pelos clientes WebRTC.

## 5. Atualizações e manutenção

- Atualize o add-on MineDev Web pela loja do Home Assistant para sincronizar os arquivos da interface e da API. A pasta privada `.env`, o `storage/` e os canais de aplicativos já publicados são preservados.
- Em hospedagem manual, sincronize o conteúdo atualizado de `MineDevWeb/console/` preservando `.env`, `storage/` e os diretórios `minechat-production` e `minechat-windows`.
- Publique novos binários e manifestos pelos scripts dos clientes. Configure o proxy ou CDN para não armazenar em cache os manifestos `version.json`; preserve o acesso HTTPS aos arquivos de atualização. A interface Windows também tem uma revisão própria para atualizações web.
- Teste os dois sentidos do áudio na mesma rede e em redes distintas. Depois teste o silenciamento, a troca de mundo, a distância acima/abaixo do limite e a atualização do aplicativo.
- Se o código funcionar, mas o áudio falhar, confira o STUN/TURN, a presença e dimensão dos jogadores e as permissões do microfone. No Windows, use o botão Testar e o ícone de debug de áudio.
