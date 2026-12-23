# MineChat para Android
## Distribuição de produção

A variante release usa o canal `minechat-production` e uma chave de assinatura exclusiva. O canal debug permanece em `minechat-release`. O aplicativo verifica SHA-256, nome do pacote, versão e certificado antes de abrir o instalador Android.

Para compilar, configure `MINECHAT_STORE_FILE` com o caminho do PKCS12 e `MINECHAT_STORE_PASS` com a senha em uma sessão local segura. Execute `gradlew assembleRelease`. Publique o APK assinado com `publish.ps1` no diretório HTTPS `minechat-production`. Incremente versionCode e versionName em build.gradle e publish.ps1 a cada versão.

Guarde uma cópia segura e independente da chave e da senha. O arquivo DPAPI local depende do usuário e do Windows. Nunca inclua a chave ou a senha no Git. A troca de assinatura exige desinstalar a versão debug antes de instalar a de produção. O vínculo local será removido e precisará ser feito novamente com /voz. Atualizações futuras de produção devem usar a mesma chave.


## Versão 0.1.7

A janela flutuante usa um microfone circular. Toque na janela para abrir os controles de imagem em imagem do Android e silenciar ou reativar o microfone. Fechar a janela mantém a sessão de voz enquanto o serviço estiver ativo. O Android controla a moldura e os botões da janela.


## Versão 0.1.6

Atualize os dois aparelhos. Com a voz ativa, ajuste **Volume das vozes** de 0,5× a 4× no MineChat. O padrão é 2,5×. A preferência fica no próprio aparelho, sem alterar o volume do jogo. Se o som distorcer, reduza o ganho. Use fones se os dois aparelhos estiverem na mesma sala.

O app solicita reprodução de baixa latência, reduz o limite da fila de áudio e acelera a negociação inicial. A sessão de voz informa ao MineDev o maior tempo de ida e volta da rede (`rttMs`), a maior espera média recente na fila de recepção (`bufferMs`) e se há retransmissão TURN (`relay`) quando disponíveis. Esses valores descrevem partes do atraso. O servidor mantém a última amostra na sessão temporária, sem armazenar áudio.

## Versão 0.1.5

O serviço de voz roda em processo separado para que o Android possa liberar a interface durante o carregamento do mundo. Se o Android encerrar o serviço por falta de memória e tentar recriá-lo em até três minutos da última atualização, o MineChat tenta retomar a sessão e preserva os controles de silêncio. A retomada depende do Android e das permissões. **Encerrar voz** cancela a retomada. Remover o app da lista de recentes encerra o serviço. Ajuste a saída pelo volume de mídia do aparelho.

Para redes diferentes, configure o [MineChat TURN](../MineChatTurn/README.md) no servidor. O vínculo com a Gamertag e a sessão de voz são independentes. O indicador de vínculo permanece mesmo se o Android interromper a voz.

Em aparelhos com pouca memória, toque em **Ativar voz** e depois **Janela flutuante** antes de entrar no Minecraft. Esse controle opcional usa imagem em imagem e mostra o estado da voz por cima do jogo. Se o aparelho oferecer a opção, toque na janela para silenciar ou reativar o microfone. Sem jogadores próximos o app libera o WebRTC e mantém o medidor local apenas na tela principal aberta. Se o Android continuar encerrando a voz, reduza os gráficos do jogo ou use um segundo aparelho para o MineChat, com a mesma Gamertag e o mundo correspondente.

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

## Versão 1.0.1

Aplica o alcance de voz definido para cada mundo na administração do MineDev e exibe a distância real em blocos.
