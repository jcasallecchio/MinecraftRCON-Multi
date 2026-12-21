# Voz por proximidade e sono

No MineDev, abra **Voz e sono** e selecione a instância no topo.

## Sono

Informe o percentual e aplique. Com 0, um jogador dormindo basta. O comando é enviado ao Bedrock da instância selecionada. Confira a resposta exibida no console e consulte `gamerule playerssleepingpercentage` se necessário. As permissões e regras do mundo continuam valendo.

## Voz

1. Com o jogador online, o administrador informa o Gamertag e gera um convite.
2. Compartilhe o código em canal privado. Ele expira em dez minutos e só pode ser usado uma vez.
3. O jogador abre `/minedev/voice.php` pelo endereço HTTPS do MineDev, cola o código e permite o microfone.
4. O microfone começa mutado. O jogador pode ativá-lo e controlar a reprodução.

A voz usa WebRTC entre navegadores. O servidor de sinalização aceita pares da mesma instância e dimensão, a até 40 blocos. O volume diminui com a distância. Posições vêm do `querytarget` do Bedrock e são amostradas periodicamente; se estiverem indisponíveis, a conexão de voz é suspensa. O áudio não é gravado pelo MineDev.

## Rede e limitações

- Fora de localhost, o navegador exige HTTPS válido para o microfone. Use o domínio HTTPS existente do MineDev.
- Para conexões entre redes diferentes, configure um servidor STUN/TURN no `.env` do MineDev. `VOICE_STUN_URL` é opcional. Para coturn com autenticação REST, configure `VOICE_TURN_URL` e `VOICE_TURN_SECRET` com o segredo do servidor. As credenciais temporárias são emitidas apenas para sessões convidadas.
- Sem TURN, algumas redes móveis ou NATs restritivos podem impedir a conexão. O TURN precisa estar acessível nas portas configuradas no seu servidor.
- O navegador pode suspender áudio ou timers em segundo plano, especialmente no celular. Valide com o Minecraft aberto; se o sistema suspender a página, será necessário um aplicativo auxiliar compatível.
- A identidade é vinculada ao convite entregue pelo administrador. Quem receber o código pode usá-lo. O áudio é ponto a ponto ou passa pelo TURN, conforme a rede. A proximidade depende da cooperação dos clientes WebRTC.
- Nenhuma alteração automática é feita nas regras do roteador ou nos mundos.
