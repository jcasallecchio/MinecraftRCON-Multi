package br.nom.casallecchio.minechat

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri

data class GameServer(val name:String,val host:String,val port:Int)

object GameServers {
    // Public DNS and ports configured for the three Bedrock instances.
    private const val HOST="minecraft.jose.casallecchio.nom.br"
    val all=listOf(
        GameServer("Abydos",HOST,19132),
        GameServer("Colinas",HOST,19134),
        GameServer("SkyBlock",HOST,19136)
    )
    fun intent(server:GameServer):Intent {
        val uri=Uri.Builder().scheme("minecraft").authority("connect")
            .appendQueryParameter("serverUrl",server.host)
            .appendQueryParameter("serverPort",server.port.toString()).build()
        return Intent(Intent.ACTION_VIEW,uri).setPackage("com.mojang.minecraftpe")
    }
}

fun launchMinecraft(context:Context,server:GameServer):String? = try {
    context.startActivity(GameServers.intent(server))
    null
} catch(_:ActivityNotFoundException) {
    "Minecraft Bedrock não está instalado ou não aceita este tipo de link."
} catch(_:SecurityException) {
    "O Android bloqueou a abertura do Minecraft. Abra o jogo e tente novamente."
} catch(_:RuntimeException) {
    "Falha ao abrir o Minecraft. Tente novamente."
}
