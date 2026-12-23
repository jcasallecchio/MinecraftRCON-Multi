# MineChat Desktop

Cliente Windows x64 para a API de voz do MineDev. Requer Windows 10/11, .NET Framework 4.8 e Microsoft Edge WebView2 Runtime. O executável inclui as bibliotecas do SDK. Se o runtime estiver ausente, a aplicação oferece a página oficial da Microsoft.

## Usar

1. No Minecraft, entre no mundo e envie /m:voz.
2. Abra MineChat.exe e informe o código privado de dez dígitos.
3. Escolha o microfone e a saída de áudio. Ative a voz.
4. Use Ctrl+Shift+M para silenciar ou F8 se ativar Push-to-talk. A janela pode ser minimizada para a bandeja. No menu da bandeja é possível encerrar ou habilitar inicialização com Windows.

O vínculo permanece no perfil WebView2 local. A mesma Gamertag deve usar uma sessão de voz por vez. O microfone só transmite quando a posição está disponível, a voz está ativa e o jogador não está silenciado. As conexões acompanham a distância e a instância do Minecraft.

## Compilar e publicar

Execute build.ps1 em PowerShell. O script obtém uma versão fixa do SDK WebView2 pelo NuGet e compila com o compilador C# do .NET Framework. Publique voice_desktop.php, assets/voice-desktop.js e assets/voice-desktop.css no console MineDev. O endereço do MineDev está em Program.cs.

Incremente Program.Version, execute build.ps1 e publique o executável como MineChat-VERSAO.exe no diretório HTTPS minechat-windows. Publique version.json com os campos version, file e sha256 do executável. A aplicação verifica o hash recebido via HTTPS, baixa a versão e abre o novo executável após encerrar a versão atual. O executável atualizado fica em %LOCALAPPDATA%\MineChatDesktop. O arquivo original permanece disponível.

A versão inicial não contém assinatura Authenticode. A distribuição pública com certificado de assinatura de código é recomendada para estabelecer a identidade do editor no Windows.

## Versão 1.0.1

A janela padrão tem 920 × 510 pixels, com a paisagem do MineChat Android e controles distribuídos em duas colunas. A seleção de saída usa o dispositivo de reprodução associado ao elemento de áudio. O botão Testar reproduz um sinal curto para verificar a saída independentemente da conexão WebRTC. O WebView2 autoriza a reprodução automática para a origem do MineDev e corrige a permissão salva pela versão anterior.

O cliente verifica o manifesto ao abrir e a cada 30 segundos. Se uma versão superior estiver disponível, a interface de voz fica bloqueada até a atualização. A publicação deve manter o manifesto atualizado após disponibilizar o executável correspondente. Se a verificação estiver indisponível, a interface fica bloqueada até a consulta voltar a funcionar.

## Versão 1.0.2

A waveform mede a captura local enquanto a faixa de transmissão permanece subordinada à presença no Minecraft, ao silenciamento administrativo e ao Push-to-Talk. A janela mantém os controles em duas colunas com ações compactas. O encerramento libera a captura e a faixa de envio.

A reprodução direta do Windows é o padrão quando há incompatibilidade com a cadeia Web Audio. O controle de volume nessa modalidade é limitado à saída do Windows. Desmarque Reprodução direta para usar a amplificação Web Audio. A interface exibe contadores cumulativos RTP e o nível recebido para diagnóstico, sem armazenar o áudio.

## Versão 1.0.3

A janela padrão tem 830 × 500 pixels. As mensagens de verificação e download de atualização aparecem no rodapé, junto ao botão de atualização. O microfone e a saída usam verde quando ativos e vermelho quando inativos.
