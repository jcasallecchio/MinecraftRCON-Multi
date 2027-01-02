package br.nom.casallecchio.minechat

import android.content.Intent
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk=[35])
class GameServersTest {
    @Test fun configuredIntents() {
        assertEquals(listOf("Abydos","Colinas","SkyBlock"),GameServers.all.map{it.name})
        assertEquals(listOf(19132,19134,19136),GameServers.all.map{it.port})
        GameServers.all.forEach { server->
            val intent=GameServers.intent(server)
            assertEquals(Intent.ACTION_VIEW,intent.action)
            assertEquals("com.mojang.minecraftpe",intent.`package`)
            val uri=intent.data!!
            assertEquals("minecraft",uri.scheme)
            assertEquals("connect",uri.host)
            assertEquals("minecraft.jose.casallecchio.nom.br",uri.getQueryParameter("serverUrl"))
            assertEquals(server.port.toString(),uri.getQueryParameter("serverPort"))
        }
    }
}
