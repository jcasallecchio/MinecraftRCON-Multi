# MineChat para Android

## Atualização pelo servidor

Desde a versão 0.1.2, o app consulta `/minedev/minechat-release/version.json` ao abrir. Quando há uma versão superior, oferece a atualização e verifica SHA-256, nome do pacote e assinatura antes de abrir o instalador Android. A permissão para instalar apps desta origem é concedida nas configurações do dispositivo. A versão 0.1.1 precisa ser atualizada uma vez manualmente.

Para publicar uma nova versão, incremente `versionCode` e `versionName` em `build.gradle`, atualize os valores em `publish.ps1`, compile com a mesma chave de assinatura e execute o script indicando o APK e o diretório de publicação. Guarde a chave fora do Git. O APK de depuração desta revisão usa a chave de desenvolvimento local.

O MineChat é um cliente de voz por proximidade para Android 8 ou superior. O código privado identifica o jogador e o mundo. O aplicativo usa Kotlin, Compose e WebRTC nativo e não pede o login do administrador.

## Jogar

1. Abra o MineChat, permita o microfone e toque em **Continuar**. Notificações habilitam os controles fora do app. Use **Ajustar** se o celular interromper a voz ao economizar bateria. Selecione MineChat na lista do Android. O caminho exato varia conforme o fabricante.
2. Entre no mundo, use `/voz` e aguarde os 10 dígitos privados. Não compartilhe o código. Se outro pacote já registrar esse comando, use `/m:voz`.
3. Digite os 10 dígitos e toque em **Vincular dispositivo** em até cinco minutos. Mesmo se o jogo sair do mundo ao trocar de app, o código continua válido até a expiração ou uso. A credencial fica cifrada com uma chave do Android Keystore.
4. Com o app aberto, toque em **Ativar voz** e volte ao jogo. A sessão continua em um serviço de primeiro plano. O aplicativo conecta jogadores da mesma instância e dimensão a até 40 blocos, usando a última posição disponível no servidor. É possível silenciar um jogador tocando no nome.
5. **Silenciar** desliga a transmissão local. **Encerrar** para a sessão e mantém o vínculo. **Desvincular** requer conexão com o servidor e remove a autorização do aparelho. Para trocar de mundo, desvincule e peça o código na outra instância.

As datas mostram o horário local do telefone. Cada conexão bem-sucedida renova a validade por 365 dias. Se a posição não estiver disponível, a voz aguarda o retorno ao jogo. A atualização de posição do servidor pode demorar de 6 a 30 segundos. Ao encerrar a tarefa do app, a voz para.

## Servidor

Use o add-on 0.4.5 ou superior com autenticação online e o pack de voz. Publique no mesmo diretório do console os arquivos `voice_api.php` e `voice_device.php` desta revisão, mantendo o restante da instalação e o arquivo de ambiente. O PHP precisa de cURL e escrita em storage. O endereço HTTPS da API está em `Api.kt`. Para hospedar em outro domínio, ajuste o endereço e recompile.

O cliente obtém uma sessão e usa as ações bind, device-status, connect, poll, signal, leave e forget. O áudio passa diretamente entre pares ou pelo TURN. Não exponha o token de administração no APK. O WebRTC pode revelar endereços de rede aos pares conectados. Veja [configuração de STUN e TURN](../MineDevWeb/console/VOICE.md). Sem um TURN acessível, o áudio pode falhar entre redes móveis ou NATs restritivos mesmo com o vínculo válido.

## Compilar e verificar no Windows

Use JDK 21, Android SDK 37 e o Gradle Wrapper incluído. Defina ANDROID_HOME para seu SDK. Na pasta MineChat execute

```powershell
.\gradlew.bat testDebugUnitTest assembleDebug
python tests/voice_protocol.py
adb install -r build/outputs/apk/debug/MineChat-debug.apk
```

O teste de integração usa Python 3 e PHP 8.2 com cURL. Ele inicia servidores temporários apenas em loopback e descarta os dados ao sair. O APK de depuração usa a chave local de desenvolvimento. Para distribuir uma versão definitiva, mantenha uma chave de assinatura de produção fora do repositório. Uma mudança de assinatura exige reinstalação e novo vínculo.

Para validar a conversa, vincule dois aparelhos a Gamertags distintas. Entre no mesmo mundo, aproxime os jogadores, teste os dois sentidos, silencie um deles e afaste-os além de 40 blocos. Repita com um dos aparelhos no 5G. Verifique também o comportamento ao alternar para o jogo, mudar de dimensão, perder a rede e encerrar a voz pela notificação.
