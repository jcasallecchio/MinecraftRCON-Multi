# MineChat Desktop para Windows

Cliente de voz por proximidade para Windows x64. O jogador pode jogar Minecraft no computador ou no celular enquanto usa o microfone e os fones do Windows.

**Versão de produção 1.0.4, revisão da interface 1.**

[Baixar MineChat Desktop 1.0.4 (EXE)](https://app.jose.casallecchio.nom.br/minedev/minechat-windows/MineChat-1.0.4.exe)

O executável acima está configurado para o servidor de JCasallecchio. Para um servidor próprio, siga a seção de compilação e publicação.

## Requisitos e instalação

- Windows 10 ou 11 x64, .NET Framework 4.8 e Microsoft Edge WebView2 Runtime.
- Microfone, dispositivo de saída e acesso à internet/ao servidor MineDev por HTTPS.

Baixe o EXE e abra diretamente. O cliente é portátil e inclui as bibliotecas do SDK WebView2. Se o runtime estiver ausente, o aplicativo oferece a página oficial da Microsoft. Instale o [WebView2 Evergreen Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) e abra o EXE novamente.

O executável atual ainda não possui assinatura Authenticode. O SmartScreen pode alertar sobre um editor desconhecido. Confirme a procedência e o hash do arquivo publicado em `version.json`; não desative o SmartScreen ou a proteção do Windows. Para distribuição pública, um certificado de assinatura de código confiável é necessário para comprovar a identidade do editor.

## Vinculação e uso

1. No Minecraft Bedrock, entre no mundo e execute `/m:voz` (ou `/voz` quando disponível).
2. Abra o MineChat no Windows, digite o código privado de dez dígitos e toque em **Ativar voz**. O código é válido por cinco minutos e só pode ser usado uma vez.
3. Selecione o microfone e a saída de áudio. Clique em **Testar** para ouvir um sinal curto no dispositivo escolhido.
4. Jogue normalmente usando o Windows para conversar. O vínculo permanece no perfil WebView2 local. Cada dispositivo recebe seu próprio código, e a sessão mais recente substitui a anterior para a mesma Gamertag no mundo.
5. Se mudar de instância, o MineChat detecta automaticamente o mundo ativo a partir da Gamertag.

Os controles estão organizados em duas linhas e duas colunas. Microfone e áudio ficam verdes quando habilitados e vermelhos quando silenciados. **Push-to-talk (F8)** alterna a transmissão enquanto F8 estiver pressionado. **Ctrl + Shift + M** alterna o microfone mesmo com a janela em segundo plano. **Encerrar chat** para a voz e preserva o vínculo; depois é possível desvincular.

O ícone de debug à esquerda do rodapé mostra ou oculta os contadores cumulativos RTP de envio/recepção e o nível recebido. A waveform representa a captura local. O cliente usa reprodução direta, com volume limitado à saída do Windows. A voz permanece ativa na bandeja do sistema; para encerrar por completo, use **Sair** no menu da bandeja. O mesmo menu oferece inicialização opcional junto com o Windows.

O servidor permite áudio entre jogadores da mesma instância e dimensão dentro do alcance configurado (40 blocos por padrão; 10 a 200). O controlador da voz e o [MineChat Android](../MineChat/README.md) são interoperáveis.

## Atualização

[Consultar manifesto publicado](https://app.jose.casallecchio.nom.br/minedev/minechat-windows/version.json).

O ícone de atualização está no canto direito do rodapé. O desktop consulta `/minedev/minechat-windows/version.json` ao abrir, a cada 30 segundos e quando o ícone é acionado.

- Uma nova versão do executável bloqueia a tela de voz até a atualização. Clique no botão ou ícone de atualização.
- O EXE é baixado pelo aplicativo, conferido por SHA-256 e aberto após encerrar a versão anterior. O novo arquivo fica em `%LOCALAPPDATA%\MineChatDesktop`. A inicialização automática, se habilitada, é atualizada para esse executável.
- A versão anterior permanece no local original. Para abrir diretamente a nova versão, use o novo EXE. Os vínculos e configurações do perfil ficam preservados.
- A partir de 1.0.4, revisões exclusivas da interface também são detectadas. Clique no ícone para recarregar a página atualizada. Uma sessão de voz ativa é encerrada nesse recarregamento; reative-a após atualizar.
- O rodapé mostra o progresso ou resultado, que desaparece após quatro segundos com uma transição suave. Se a verificação de versão estiver indisponível, a interface de voz aguarda o restabelecimento.

## Compilar e publicar para um servidor próprio

Primeiro instale o MinecraftRCON Multi e o MineDev atualizado, seguindo [instalação e configuração da voz](../MineDevWeb/console/VOICE.md). O servidor precisa ser alcançável por HTTPS.

O build usa PowerShell, o compilador C# do .NET Framework na pasta `%WINDIR%\Microsoft.NET\Framework64\v4.0.30319` e uma versão fixa do SDK WebView2 obtida pelo NuGet. Não é necessário instalar um SDK .NET adicional para o build atual.

1. Abra `Program.cs`. Edite `Program.Root` com a base HTTPS do seu MineDev, incluindo a barra final. Ajuste também os valores de host em `AllowedOrigin` e `Allowed` para o mesmo domínio; mantenha a restrição de origem. Se utilizar um caminho diferente de `/minedev/`, ajuste `Allowed` para a rota de `voice_desktop.php` correspondente.
2. Para uma nova versão nativa, altere `Program.Version`, `AssemblyVersion` e `AssemblyFileVersion`. Na pasta MineChatDesktop, execute:

~~~powershell
.\build.ps1
~~~

O executável é gerado em `dist\MineChat.exe`.

3. Para publicar a versão nativa, execute o script com a pasta do console já instalada e o executável:

~~~powershell
.\publish.ps1 -ConsoleDirectory '\\IP_DO_HA\share\htdocs\minedev' -Exe '.\dist\MineChat.exe'
~~~

Antes de publicar alterações na interface, mantenha `console/` e `MineDevWeb/console/` idênticas com `python tools/sync_minedev_web.py --write` a partir da raiz do repositório.

O script publica o EXE na pasta `minechat-windows` (com o nome `MineChat-VERSAO.exe`), os arquivos PHP/JS/CSS da interface e, por último, o manifesto `version.json`. Ele inclui `version`, `file`, `sha256` e `interfaceRevision`.

4. Para publicar somente uma alteração na interface, incremente o meta campo `interface-revision` em `MineDevWeb/console/voice_desktop.php` e o sufixo de cache dos arquivos CSS/JS. Execute:

~~~powershell
.\publish.ps1 -ConsoleDirectory '\\IP_DO_HA\share\htdocs\minedev'
~~~

O executável da versão vigente deve existir na pasta de distribuição. A revisão publicada deve ser crescente; o aplicativo verifica a revisão independentemente da versão nativa. Valide os links HTTPS do manifesto e EXE, o hash do arquivo e a versão da interface após publicar.

## Diagnóstico

- **Sem microfone** — confira o dispositivo selecionado e as permissões de microfone do Windows para aplicativos de área de trabalho.
- **Sem recepção** — selecione a saída adequada, utilize Testar, confira o estado do áudio e ative o debug para verificar se os pacotes de recepção aumentam enquanto o outro jogador fala.
- **Envio/recepção zerados** — confirme que os dois jogadores estão no mundo e no alcance de voz. O WebRTC encerra a conexão com jogadores fora desse alcance.
- **A janela fechou mas o microfone continua ativo** — o MineChat está na bandeja. Use o menu **Sair** para encerrar.
- **Falha de atualização** — confirme que o manifesto e o EXE estão disponíveis por HTTPS e que o hash corresponde.

O projeto guarda apenas a classificação da plataforma, dados do vínculo e métricas temporárias de voz. O áudio é cifrado pelo WebRTC e não é armazenado no MineDev.
