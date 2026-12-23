# MineChat TURN

Complemento opcional para redes IPv4 com um único roteador, IPv4 público, IP local reservado para o Home Assistant e descoberta IGD disponível. Usa coturn para STUN e retransmissão de voz com credenciais temporárias. O Bedrock continua usando suas próprias portas.

## Instalação

1. Instale **MineChat TURN** pelo repositório de complementos. Para instalação local alternativa, copie apenas Dockerfile, config.json e server.py para `/addons/minechat_turn/` e atualize a loja. Use uma instalação por servidor.
2. Na pasta de configuração do complemento, crie o arquivo privado `turn-secret` com 32 bytes aleatórios em hexadecimal, sem aspas. Exemplo para o terminal com acesso a `/addon_configs`, dentro da pasta correta (`local_minechat_turn` na instalação local ou `<prefixo>_minechat_turn` pelo repositório). Preserve a chave se o arquivo já existir.

```sh
(umask 077 && set -C && openssl rand -hex 32 > turn-secret)
```

3. Aponte um nome DNS diretamente ao IPv4 público atualizado do roteador. Encaminhe **3478 UDP e TCP** e **29000 a 29019 UDP** para o Home Assistant nas mesmas portas. Por padrão `upnp: false` deixa os encaminhamentos manuais. Com IGD já disponível e se desejar autorizar o complemento a abrir essas portas automaticamente, use `upnp: true`. A verificação do IPv4 público via IGD ocorre nos dois modos. A cada três minutos o complemento consulta o endereço e verifica as regras automáticas, renovando concessões de 20 minutos perto do vencimento. Ao desativar, aguarde a expiração ou remova apenas as regras MineChat no roteador.
4. Configure no `.env` privado do MineDev, substituindo o domínio e o valor de exemplo pelo conteúdo exato do arquivo. Mantenha a chave fora do Git, do APK, de páginas e de logs.

```ini
VOICE_STUN_URL=stun:voz.example.org:3478
VOICE_TURN_URL=turn:voz.example.org:3478
VOICE_TURN_SECRET=SUBSTITUA_PELOS_64_CARACTERES
```

5. Inicie o complemento. Confira no log a inicialização, teste dois aparelhos com a voz ativada, no mesmo mundo e dimensão, dentro do alcance configurado no MineDev (40 blocos por padrão). Teste também com um aparelho em dados móveis. Em caso de rotação da chave, reinicie o complemento e reconecte a voz nos clientes.

## Diagnóstico

- A configuração usa IPv4, TURN sobre UDP ou TCP, sem TLS na porta 3478. O tráfego de mídia WebRTC permanece cifrado. Redes que só permitem HTTPS podem exigir outro provedor com `turns:`.
- As credenciais temporárias duram uma hora. Há 20 alocações simultâneas no total e até quatro por usuário TURN. Um aparelho pode ocupar mais de uma. Mantenha os relógios sincronizados.
- O TURN recusa pares em redes privadas. É esperado que apareçam recusas de candidatos locais quando os aparelhos estão no Wi-Fi. A seleção da rota é feita por WebRTC. Um candidato relay comprova que o aparelho obteve uma alocação, sem garantir que foi a rota escolhida.
- O serviço depende de DNS atualizado, IGD e acesso às portas. CGNAT e NAT duplo podem exigir um TURN externo. Se o roteador não oferecer IGD, use um servidor TURN externo no MineDev.
