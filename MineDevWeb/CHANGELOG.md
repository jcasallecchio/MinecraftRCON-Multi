# Histórico de versões

## 0.1.7

- Integra o MineChat Desktop 1.0.4 e o MineChat Android 1.0.1, com troca automática de mundo e vínculos persistentes.
- Adiciona alcance de voz de 10 a 200 blocos por instância, administração com ícones de plataforma, silenciamento, escuta e desvinculação.
- Inclui reprodução direta no Desktop, Push-to-talk, contadores RTP opcionais e detecção de atualização da interface e do executável.
- Sincroniza a distribuição manual e o pacote do add-on. Documenta instalação, compilação e publicação dos dois clientes.

## 0.1.6

- Aceita as métricas temporárias de rede e reprodução do MineChat 0.1.6.

- Oferece STUN e TURN com UDP e TCP e credenciais temporárias para a voz. O MineChat renegocia a sessão quando os endereços mudam.
- Registra o horário dos últimos sinais de conexão por categoria para diagnosticar falhas sem gravar áudio.

## 0.1.5

- Integra o [MineChat para Android](../MineChat/README.md) à API de voz. O jogador pode vincular o aparelho antes de ativar o microfone.
- Mostra o mundo, a data de vínculo e a validade. Ao desvincular, o servidor revoga as sessões de voz do aparelho.
- Mantém o fluxo de entrada pelo navegador.

## 0.1.4

- Autorização de voz por !voz no chat e navegador lembrado.

## 0.1.3

- Entrada autônoma na voz por link privado ou código de confirmação.
- Remoção do controle de sono duplicado.

## 0.1.2

- Adiciona controles de sono por instância e voz por proximidade via WebRTC.
- Inclui convites individuais de uso único e documentação de HTTPS e TURN.

## 0.1.1

- Aceita também `unmined.index.html` nos snapshots de versões do uNmINeD que usam esse nome.
- Completa as instruções de download do CLI e acesso ao compartilhamento Samba.

## 0.1.0

- Inclui Apache/PHP, cURL e `mod_rewrite` para hospedar o MineDev no Home Assistant OS.
- Publica `console/` no compartilhamento `/share`, preservando `.env` e `storage/` entre atualizações.
