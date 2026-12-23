# MineDev Web

Add-on opcional para hospedar o MineDev Console no mesmo Home Assistant OS que executa o MinecraftRCON Multi. Apache/PHP com cURL e `mod_rewrite` são incluídos na imagem. Os arquivos privados `.env`, mapas e histórico persistem em `/share/htdocs/minedev/`, fora da imagem.

Instale primeiro MinecraftRCON Multi e ao menos uma instância. Depois instale este add-on, abra o terminal com acesso ao Docker do host e execute o procedimento de [primeiro acesso](DOCS.md). A porta local padrão do painel é `8099/TCP` e pode ser alterada nas opções de rede do add-on. Use HTTPS ou VPN para acesso externo.

## Voz por proximidade

Os jogadores enviam `/voz` no jogo e usam o código privado no [MineChat para Android](../MineChat/README.md), no [MineChat Desktop](../MineChatDesktop/README.md) ou no navegador. O aplicativo mantém a sessão de voz ao voltar para o Minecraft. Consulte [configuração e limitações](console/VOICE.md) antes de habilitar o microfone. A voz requer HTTPS e pode precisar de TURN.
