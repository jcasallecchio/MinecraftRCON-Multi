# Voz por proximidade

1. Abra a página de voz pelo link no MineDev ou pelo endereço HTTPS `/minedev/voice.php`.
2. Selecione o mundo e informe sua GameTag enquanto estiver online.
3. Solicite a entrada e abra o link da mensagem privada no Minecraft.
4. Toque em conectar e permita o microfone. Ele começa mutado. Se o jogo não abrir links, use o código de oito dígitos da mesma mensagem na página que fez a solicitação.

Configure `VOICE_PUBLIC_URL` com a URL HTTPS completa de `voice.php` para enviar links de uso único. Sem essa opção, o servidor envia apenas o código. O link expira em cinco minutos e pode ser aberto em outro navegador. O código de oito dígitos é válido somente na sessão que o solicitou. Há limites de tentativas e de envio por jogador e endereço. O servidor envia a mensagem pelo comando privado `tell`. Administradores com acesso aos logs do RCON podem ver o comando e o código durante sua validade. Use HTTPS e restrinja o acesso aos logs e ao RCON.

A voz usa WebRTC entre navegadores. O servidor de sinalização aceita pares da mesma instância e dimensão, a até 40 blocos. O volume diminui com a distância. Posições vêm do `querytarget` do Bedrock e são amostradas periodicamente. Se estiverem indisponíveis, a conexão de voz é suspensa. O áudio não é gravado pelo MineDev.

## Rede e limitações

- Fora de localhost, o navegador exige HTTPS válido para o microfone. Use o domínio HTTPS existente do MineDev.
- Para conexões entre redes diferentes, configure um servidor STUN/TURN no `.env` do MineDev. `VOICE_STUN_URL` é opcional. Para coturn com autenticação REST, configure `VOICE_TURN_URL` e `VOICE_TURN_SECRET` com o segredo do servidor. As credenciais temporárias são emitidas apenas para sessões convidadas.
- Sem TURN, algumas redes móveis ou NATs restritivos podem impedir a conexão. O TURN precisa estar acessível nas portas configuradas no seu servidor.
- O navegador pode suspender áudio ou timers em segundo plano, especialmente no celular. Valide com o Minecraft aberto; se o sistema suspender a página, será necessário um aplicativo auxiliar compatível.
- A identidade é vinculada ao convite entregue pelo administrador. Quem receber o código pode usá-lo. O áudio é ponto a ponto ou passa pelo TURN, conforme a rede. A proximidade depende da cooperação dos clientes WebRTC.
- Nenhuma alteração automática é feita nas regras do roteador ou nos mundos.
