package br.nom.casallecchio.minechat

import androidx.activity.compose.setContent
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import org.junit.*
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk=[35],qualifiers="w320dp-h568dp-port-mdpi")
class ServerPickerTest {
    @get:Rule val compose=createAndroidComposeRule<MainActivity>()
    @Test fun pickAndClose() {
        var selected:GameServer?=null
        var closed=false
        compose.runOnUiThread {
            compose.activity.setContent {
                ServerPickerDialog({closed=true},{selected=it})
            }
        }
        for(server in GameServers.all) compose.onNodeWithText(server.name).assertIsDisplayed()
        compose.onNodeWithText("SkyBlock").performClick()
        assertEquals(19136,selected?.port)
        compose.onNodeWithText("Fechar").performClick()
        assertTrue(closed)
    }
}

