# Voz por proximidade

No Android, use o [MineChat](../../MineChat/README.md) para manter a conversa enquanto joga. O app usa a mesma API do navegador a partir do MineDev Web 0.1.5. Cada dispositivo precisa de seu próprio código. A sessão de voz mais recente substitui a anterior para a mesma Gamertag no mesmo mundo.

## Acesso pelo navegador

1. Entre no mundo Bedrock e envie `/voz` no jogo.
2. O servidor envia um código privado de 10 dígitos ao jogador.
3. Abra a página HTTPS `/minedev/voice.php`, digite o código e autorize o microfone.
4. O navegador fica autorizado por até um ano, renovado ao conectar. Nas próximas visitas basta conectar. Use **Esquecer este dispositivo** em computadores compartilhados.

O código expira em cinco minutos e só pode ser usado uma vez. O servidor precisa de `online-mode=true`. O código é vinculado à GameTag identificada pelo Bedrock. A autorização é armazenada em cookie seguro neste navegador. Se apagar cookies ou trocar de navegador, envie `/voz` novamente.

Ao trocar de instância, o MineDev procura a GameTag vinculada nas posições online das instâncias configuradas. Quando encontra uma única correspondência, atualiza o mundo da sessão e renegocia a voz automaticamente. A detecção acompanha a atualização das posições e pode levar alguns segundos. Se houver mais de uma correspondência ou as posições estiverem indisponíveis, o vínculo permanece no mundo anterior até a identificação ser possível.

A voz usa WebRTC entre navegadores. O servidor de sinalização aceita pares da mesma instância e dimensão, a até 40 blocos. O volume diminui com a distância. Posições vêm do `querytarget` do Bedrock e são amostradas periodicamente. Se estiverem indisponíveis, a conexão de voz é suspensa. O áudio não é gravado pelo MineDev.

## Rede e limitações

Consulte o [guia do MineChat TURN](../../MineChatTurn/README.md) para instalar o retransmissor opcional no Home Assistant. O MineDev Web 0.1.6 oferece UDP e TCP quando recebe uma URL `turn:` sem parâmetros. Se alterar a configuração, o MineChat renegocia a conexão e o navegador pode precisar reconectar.

- Fora de localhost, o navegador exige HTTPS válido para o microfone. Use o domínio HTTPS existente do MineDev.
- Para conexões entre redes diferentes, configure um servidor STUN/TURN no `.env` do MineDev. `VOICE_STUN_URL` é opcional. Para coturn com autenticação REST, configure `VOICE_TURN_URL` e `VOICE_TURN_SECRET` com o segredo do servidor. As credenciais temporárias são emitidas apenas para sessões convidadas.
- Sem TURN, algumas redes móveis ou NATs restritivos podem impedir a conexão. O TURN precisa estar acessível nas portas configuradas no seu servidor.
- O navegador pode suspender o áudio em segundo plano, especialmente no celular. No MineChat, toque em **Ativar voz** antes de voltar ao jogo. Se quiser os controles de voz na notificação, permita as notificações do aplicativo.
- A identidade é vinculada à GameTag pelo servidor. Quem receber o código pode usá-lo. O áudio é ponto a ponto ou passa pelo TURN, conforme a rede. A proximidade depende da cooperação dos clientes WebRTC.

O add-on adiciona o behavior pack de voz ao mundo e preserva os packs existentes. A ativacao de behavior packs pode afetar conquistas. Faca backup antes da atualizacao.

Se houver conflito com outro comando voz, use /m:voz.

## Alcance configurável por mundo

Na aba Chat por Voz do MineDev, selecione o mundo, informe o alcance em blocos (10 a 200) e clique em Salvar alcance. O valor padrão é 40 e fica salvo por instância no estado privado do serviço de voz. A alteração entra em vigor na próxima consulta das sessões, sem reiniciar o Bedrock. Jogadores de dimensões diferentes permanecem separados. O volume diminui linearmente até zero no limite configurado.
Os clientes atualizados recebem a distância real e o alcance configurado. Clientes antigos recebem a distância proporcional ao alcance original de 40 blocos, preservando o comportamento de áudio durante a atualização. Atualize o MineChat Android para exibir a distância real.

O botão circular flutuante na aba Chat por Voz abre o formulário de alcance. A coluna Plataforma identifica Mobile ou Desktop pela classe do dispositivo que usa a API de voz e guarda apenas essa classificação. Vínculos antigos ainda sem identificação são atualizados na próxima comunicação do aplicativo.
