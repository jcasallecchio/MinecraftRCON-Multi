<p align="center">
  <img src="MinecraftRCON/icon.png" width="96" alt="MinecraftRCON Multi">
</p>

<h1 align="center">MinecraftRCON Multi</h1>

<p align="center">Gerencie até cinco mundos Minecraft Bedrock simultaneamente no Home Assistant, com APIs RCON separadas e painel MineDev com seletor de instância.</p>

<p align="center">
  <a href="https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fjcasallecchio%2FMinecraftRCON-Multi"><img src="https://my.home-assistant.io/badges/supervisor_add_addon_repository.svg" alt="Adicionar repositório ao Home Assistant"></a>
</p>

## Recursos

- **Até cinco servidores Bedrock ativos ao mesmo tempo.** Cada instância tem mundo, propriedades, logs, backups, feed, estatísticas e sessão de processo próprios.
- **Portas independentes.** Cada instância usa a porta configurada para sinalização TCP e tráfego UDP NetherNet, além de uma porta TCP própria para a API RCON.
- **Atualização automática do Bedrock.** Cada instância consulta a distribuição oficial na inicialização e preserva seu mundo e arquivos próprios durante atualizações.
- **MineDev Console multi-instância.** Selecione um servidor também no celular para ver telemetria, alternar Terminal/Feed de jogadores no mesmo quadro, consultar estatísticas e explorar um mapa web dos chunks já descobertos. O painel pode ser instalado na tela inicial como aplicativo web.
- **MineDev Web opcional.** Um segundo add-on do mesmo repositório hospeda o painel com Apache/PHP no Home Assistant e mantém configuração, histórico e mapas em `/share`.
- **MineChat para Android e Windows.** Voz por proximidade, vínculo por Gamertag, troca automática de mundo, alcance configurável e atualizações pelo servidor.
- **Backups e restauração por mundo.** Agendamento, retenção e operação autenticada são separados por instância.
- **Padrões de acesso claros.** A allowlist de jogadores começa desligada; o envio opcional de telemetria do servidor Bedrock à Mojang/Microsoft começa ligado, com controles para ambos.

## Instalação rápida

1. No Home Assistant OS, abra **Configurações → Aplicativos (ou Add-ons) → Instalar aplicativo → ⋮ → Repositórios**.
2. Adicione `https://github.com/jcasallecchio/MinecraftRCON-Multi` ou use o botão acima.
3. Instale **MinecraftRCON Multi**, adicione pelo menos um mundo em **Mundos/instâncias** e defina `rcon_token` com pelo menos 32 caracteres.
4. Salve, inicie o add-on e confira os logs. No Minecraft, conecte ao IP do Home Assistant e à porta configurada para o mundo.
5. Para o painel, instale o add-on **MineDev Web** do mesmo repositório e siga o [primeiro acesso](MineDevWeb/DOCS.md). O painel usa a porta local `8099/TCP` por padrão.

Para instalar todos os componentes, comece pelo [roteiro de instalação do zero](docs/instalacao-do-zero.md). Veja também [configuração, portas e migração](MinecraftRCON/DOCS.md), [acesso remoto com DuckDNS ou DNS](docs/acesso-remoto.md) e [instalação do MineDev](console/README.md).

Para o mapa MineDev, a partir do add-on **0.4.0** o Home Assistant gera a camada inicial da seed e processa estruturas e outros locais por setor. O snapshot dos chunks explorados ainda usa o uNmINeD CLI em um computador com acesso ao compartilhamento. Consulte [preparação completa do mapa](console/README.md#preparar-uma-instalação-nova-do-mapa).

## MineChat — voz por proximidade

| Cliente | Instalação e atualização | Download de produção |
| --- | --- | --- |
| Android 1.0.1 | [Guia completo](MineChat/README.md) | [APK assinado](https://app.jose.casallecchio.nom.br/minedev/minechat-production/minechat.apk) |
| Windows 1.0.4 | [Guia completo](MineChatDesktop/README.md) | [EXE portátil x64](https://app.jose.casallecchio.nom.br/minedev/minechat-windows/MineChat-1.0.4.exe) |

Os binários acima atendem ao servidor de JCasallecchio. Para hospedar o seu próprio servidor, siga os guias de compilação e publicação. Configure o [serviço de voz](MineDevWeb/console/VOICE.md) e, se necessário, o [MineChat TURN](MineChatTurn/README.md). Os jogadores solicitam um código privado com `/m:voz` no Minecraft e conversam no Android, no Windows ou no navegador, dentro do alcance configurado por mundo.

## Console e segurança

O add-on expõe a API HTTP autenticada em `19233/TCP` para a primeira instância, `19234/TCP` para a segunda e assim por diante. Restrinja essas portas à rede local ou VPN; não as encaminhe pela internet. Encaminhe no roteador apenas as portas do jogo que você quer disponibilizar.

O MineDev é um painel PHP opcional. O add-on MineDev Web inclui a hospedagem necessária; também é possível hospedar `console/` em outro servidor Apache/PHP. Guarde URLs e tokens das instâncias no `.env` fora do controle de versão. O seletor do navegador recebe somente os nomes e IDs públicos configurados.

## Documentação

| Guia | Conteúdo |
| --- | --- |
| [Add-on, configuração e migração](MinecraftRCON/DOCS.md) | Formulário de instâncias, diretórios, portas, backups, API, recursos e migração de um mundo existente |
| [Instalação do zero](docs/instalacao-do-zero.md) | Sequência completa, pré-requisitos e verificação final |
| [Acesso externo](docs/acesso-remoto.md) | Encaminhamento TCP/UDP, DuckDNS e DNS-only na Cloudflare |
| [MineDev Console](console/README.md) | Instalação, login, `.env`, associação das APIs e uso do seletor |
| [MineDev Web](MineDevWeb/DOCS.md) | Add-on opcional de Apache/PHP no Home Assistant e primeiro acesso |
| [Hospedagem do MineDev](docs/hospedagem-minedev.md) | Apache/PHP, publicação dos arquivos e verificação de segurança |
| [Pacotes adicionais](docs/pacotes-adicionais.md) | Behavior/resource packs e associação por mundo |
| [Voz por proximidade](MineDevWeb/console/VOICE.md) | Instalação e configuração de voz, administração e diagnóstico |
| [MineChat Android](MineChat/README.md) | Instalação, atualização, assinatura e publicação do APK |
| [MineChat Desktop](MineChatDesktop/README.md) | Instalação, atualização e publicação do EXE e da interface |
| [MineChat TURN](MineChatTurn/README.md) | Rede, portas, DNS e credenciais do retransmissor |
| [Histórico](MinecraftRCON/CHANGELOG.md) | Alterações desta linha multi-instância |

## Limites conhecidos

- O limite atual é cinco instâncias por add-on. Cada processo Bedrock usa CPU, memória, armazenamento e tráfego próprios; o número suportado na configuração não significa que qualquer host consiga manter cinco mundos carregados com bom desempenho.
- A lista é lida ao iniciar o add-on. Depois de mudar IDs, mundos ou portas, reinicie o add-on.
- A lista começa vazia em novas instalações. Cadastre ao menos um mundo antes de iniciar; o add-on não inicia processos Bedrock até essa configuração.
- A primeira instalação de cada mundo baixa sua própria distribuição Bedrock. Reserve espaço para os arquivos do servidor, mundos e backups.
- `enable-lan-visibility=false` evita que os mundos disputem os anúncios LAN na mesma rede. Adicione os servidores manualmente no jogo usando IP e porta.
- Esta é uma cópia independente do projeto [MinecraftRCON](https://github.com/jcasallecchio/MinecraftRCON). Ela não atualiza nem modifica a instalação anterior.

## Créditos

Baseado no add-on original de [jdeath](https://github.com/jdeath/homeassistant-addons). Código sob a [licença MIT](LICENSE.txt).
