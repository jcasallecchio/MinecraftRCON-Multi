# MineServ para Android

Cliente de voz por proximidade do MinecraftRCON Multi. Utiliza Kotlin, Compose e WebRTC. O jogador recebe uma autorização individual dentro do Minecraft e conversa enquanto joga.

**Versão de produção 1.0.2 (código 13).**

[Baixar MineServ Android (APK de produção)](https://app.jose.casallecchio.nom.br/minedev/minechat-production/minechat.apk)

O APK acima está configurado para o servidor de JCasallecchio. Para operar um servidor próprio, siga a seção de compilação e publicação abaixo.

## Instalação e primeiro acesso

1. Use um telefone Android 8 ou superior (API 26). Para atualização automática, recomenda-se Android 9 ou superior.
2. Baixe o APK pelo endereço HTTPS acima. Abra o arquivo baixado e autorize a instalação pelo navegador ou gerenciador de arquivos, se o Android solicitar. Conclua a instalação.
3. Abra o MineServ. Conceda acesso ao microfone. Notificações permitem usar os controles fora do aplicativo. Em **Bateria**, permita o uso sem restrições se o aparelho encerrar a voz ao abrir o jogo.
4. Entre no mundo do Minecraft Bedrock e execute `/m:voz` (ou `/voz` quando estiver disponível). Aguarde o código privado de dez dígitos, válido por cinco minutos e de uso único.
5. Volte ao MineServ, informe o código e toque em **Vincular dispositivo**. O código continua válido mesmo que o Minecraft desconecte durante a troca de aplicativo.
6. Toque em **Ativar voz**. Autorize **Exibir sobre outros aplicativos** quando solicitado e toque novamente em **Ativar voz**. O ícone circular do microfone aparece sobre o jogo. Arraste para reposicioná-lo ou toque para silenciar/reativar.
7. Volte ao Minecraft. A voz continua em um serviço de primeiro plano. O volume pode ser ajustado na tela vinculada.

Não é necessário acessar o login administrativo do MineDev. O vínculo fica cifrado no Android Keystore e tem validade renovável de 365 dias. Ao mudar de mundo, o servidor detecta a Gamertag online e troca a instância automaticamente. Cada dispositivo usa um código próprio. Mantenha uma sessão de voz por Gamertag no mesmo mundo.

## Servidores

Na tela vinculada, toque em **Servidores** abaixo de **Ativar voz**. Escolha Abydos, Colinas ou SkyBlock para abrir o Minecraft Bedrock com o endereço e a porta correspondentes.

| Mundo | Host | Porta |
| --- | --- | ---: |
| Abydos | minecraft.jose.casallecchio.nom.br | 19132 |
| Colinas | minecraft.jose.casallecchio.nom.br | 19134 |
| SkyBlock | minecraft.jose.casallecchio.nom.br | 19136 |

O Android recebe um Intent ACTION_VIEW direcionado a com.mojang.minecraftpe com URI minecraft://connect. Se não houver um aplicativo compatível, o MineServ informa a falha. A conexão final depende do Minecraft e da rede.

O nome exibido mudou para MineServ. O pacote br.nom.casallecchio.minechat, os dados locais, o armazenamento de vínculo e o canal de atualização minechat-production permanecem os mesmos. Para atualizar sem perder dados, instale sobre a versão anterior assinada com a mesma chave de produção.

## Controles de voz

- Ícone flutuante verde quando disponível e vermelho quando silenciado, incluindo silenciamento administrativo.
- **Amplificar Volume do Chat** de 0,5× a 4×. O padrão é 2,5×. Ajuste o volume de mídia do Android se necessário.
- A waveform mostra o nível de captura. A lista de jogadores próximos permite silenciar individualmente a recepção.
- **Encerrar Chat** encerra a sessão e mantém o vínculo. **Desvincular** revoga a autorização do aparelho.
- Jogadores precisam estar no mesmo mundo e dimensão, dentro do alcance configurado no MineDev (40 blocos por padrão, entre 10 e 200). O volume diminui com a distância. Posições são atualizadas periodicamente, normalmente em 6 a 30 segundos.

## Atualizar o aplicativo

[Consultar manifesto de produção](https://app.jose.casallecchio.nom.br/minedev/minechat-production/version.json).

A variante de produção consulta `/minedev/minechat-production/version.json` ao abrir. Se existir uma versão de código superior, a tela de atualização exige a instalação para continuar.

1. Abra o MineServ e toque em **Atualizar**.
2. Se for solicitado, permita que o próprio MineServ instale aplicativos desta origem. Volte ao aplicativo e toque novamente em **Atualizar**.
3. Aguarde o download e a abertura do instalador do Android. Confirme a atualização.
4. Abra a nova versão. O vínculo permanece salvo em atualizações com a mesma assinatura.

O aplicativo verifica o SHA-256, o ID de pacote, o código de versão e o certificado do APK antes de abrir o instalador. Em Android 8/8.1, a verificação automática usa APIs de assinatura mais recentes; utilize o APK de produção atualizado manualmente, com a mesma assinatura. Se estiver usando uma variante debug, ela usa outro canal e outra chave. Para migrar à produção, desinstale a variante debug, instale a release e vincule novamente.

## Requisitos do servidor

- MinecraftRCON Multi 0.4.5 ou superior, com autenticação `online-mode=true` e behavior pack de voz que registra `/m:voz`.
- MineDev Web 0.1.7 ou o console atualizado de `MineDevWeb/console/`, com API de voz, PHP/cURL e storage gravável.
- HTTPS válido. Para redes móveis ou NAT restritivo, configure [MineChat TURN](../MineChatTurn/README.md).
- Consulte [instalação e configuração da voz](../MineDevWeb/console/VOICE.md) para preparar o servidor.

## Compilar e publicar para um servidor próprio

Use JDK 21, Android SDK 37, o Gradle Wrapper incluído e PowerShell. A compilação precisa de acesso às dependências do Google Maven e Maven Central quando ainda não estiverem no cache. Configure `JAVA_HOME` e `ANDROID_HOME`.

1. Edite o endereço HTTPS da API em `src/main/java/br/nom/casallecchio/minechat/Api.kt` e a base de atualização em `Updater.kt`, ambos dentro da pasta MineChat. Use a mesma hospedagem HTTPS do MineDev, terminado em `/minedev/` no canal de atualização.
2. A partir da pasta MineChat, valide o projeto com:

~~~powershell
.\gradlew.bat testDebugUnitTest assembleDebug
python tests/voice_protocol.py
~~~

O teste de protocolo requer Python 3 e PHP 8.2+ com cURL. Usa apenas servidores simulados em loopback e dados descartáveis. O APK debug pode ser instalado em um dispositivo de teste com ADB.

~~~powershell
adb install -r build/outputs/apk/debug/MineChat-debug.apk
~~~

3. Para distribuir sua própria release, use uma chave de assinatura de produção com alias `minechat`. Caso seja a primeira publicação, crie a chave em uma pasta privada fora do Git (o keytool solicita as senhas interativamente).

~~~powershell
keytool -genkeypair -storetype PKCS12 -keystore C:\CaminhoPrivado\minechat.p12 -alias minechat -keyalg RSA -keysize 3072 -validity 10000
~~~

Preserve e faça backup seguro da chave e da senha. Em todas as atualizações da mesma instalação, utilize a mesma chave.

~~~powershell
$env:MINECHAT_STORE_FILE = 'C:\CaminhoPrivado\minechat.p12'
$segredo = Read-Host 'Senha da chave de produção' -AsSecureString
$env:MINECHAT_STORE_PASS = [System.Net.NetworkCredential]::new('', $segredo).Password
try {
    .\gradlew.bat assembleRelease
    if ($LASTEXITCODE -ne 0) { throw 'Falha na compilação' }
} finally {
    Remove-Item Env:MINECHAT_STORE_PASS,Env:MINECHAT_STORE_FILE -ErrorAction SilentlyContinue
}
~~~

4. Para cada lançamento, incremente `versionCode` e `versionName` em `build.gradle` e os valores correspondentes em `publish.ps1`. Compile o APK release, valide a assinatura com o `apksigner` do SDK e publique.

~~~powershell
.\publish.ps1 -ReleaseDirectory '\\IP_DO_HA\share\htdocs\minedev\minechat-production' -Apk '.\build\outputs\apk\release\MineChat-release.apk'
~~~

O script publica `minechat.apk` para instalação manual, o arquivo com nome imutável `minechat-CODIGO-SHA256.apk` para atualização automática e `version.json` com `versionCode`, `versionName` e `sha256`. O manifesto é publicado por último. Para publicação debug, utilize uma pasta separada chamada `minechat-release` e a mesma assinatura debug nos aparelhos de teste.

Verifique pelo HTTPS do seu domínio se o manifesto e o APK podem ser baixados e se o hash corresponde. Preserve a chave, o APK anterior e o manifesto para recuperação. O APK de produção de JCasallecchio não pode ser atualizado com uma chave particular de outro administrador.

## Diagnóstico

- **Código inválido** — gere um novo código no jogo e confirme a autenticação online e o mundo.
- **Voz interrompida ao abrir o jogo** — confira a permissão de sobreposição, notificações, uso de bateria sem restrições e memória disponível. Em aparelhos limitados, reduza a renderização do Minecraft.
- **Um jogador não ouve** — confira o ícone do microfone, a saída de mídia, a dimensão e o alcance de voz. Teste ambos os sentidos e depois redes diferentes.
- **Falha ao atualizar** — verifique a permissão de instalação, o canal e a assinatura. O link de produção acima permite baixar manualmente a versão atual.

A voz é cifrada pelo WebRTC. O áudio não é guardado no MineDev. A sessão pode enviar métricas temporárias de conexão, incluindo RTT, espera do buffer, uso de TURN e indicação de fala.
