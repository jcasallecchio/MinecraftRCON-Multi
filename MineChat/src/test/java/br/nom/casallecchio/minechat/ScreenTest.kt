package br.nom.casallecchio.minechat

import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import org.junit.*
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import androidx.lifecycle.Lifecycle
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk=[35])
class ScreenTest {
    @get:Rule val compose=createAndroidComposeRule<MainActivity>()
    private fun checklist(){
        compose.onNodeWithText("Antes de jogar").assertIsDisplayed()
        compose.onAllNodesWithText("Permitir")[0].assertIsDisplayed()
        compose.onNodeWithText("Ajustar").performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("Continuar").performScrollTo().assertIsDisplayed().assertIsNotEnabled()
        shadowOf(compose.activity.application).grantPermissions(android.Manifest.permission.RECORD_AUDIO)
        compose.activityRule.scenario.moveToState(Lifecycle.State.STARTED)
        compose.activityRule.scenario.moveToState(Lifecycle.State.RESUMED)
        compose.onNodeWithText("Continuar").performScrollTo().assertIsEnabled().performClick()
        compose.waitUntil(5000) {
            compose.onAllNodes(hasSetTextAction()).fetchSemanticsNodes().isNotEmpty()
        }
        val field=compose.onNode(hasSetTextAction())
        field.performScrollTo().performTextInput("12345a6789")
        val bind=compose.onNodeWithText("Vincular dispositivo")
        bind.performScrollTo().assertIsNotEnabled()
        field.performTextInput("0")
        bind.performScrollTo().assertIsDisplayed().assertIsEnabled()
        // Simulate an existing linked profile without sending a code or starting audio.
        try {
            VoiceService.state.value=VoiceState(profile=Profile("JogadorTeste","Colinas",1800000000L,1831536000L))
            compose.onNodeWithText("JogadorTeste").performScrollTo().assertIsDisplayed()
            for(text in listOf("Vinculado em","Válido até","Ativar voz","Desvincular")){
                compose.onNodeWithText(text).performScrollTo().assertIsDisplayed()
            }
            compose.onNodeWithText("Desvincular").performClick()
            compose.onNodeWithText("Cancelar").assertIsDisplayed().performClick()
        } finally {
            VoiceService.state.value=VoiceState()
        }
    }
    @Test @Config(qualifiers="w320dp-h568dp-port-mdpi") fun compact()=checklist()
    @Test @Config(qualifiers="w375dp-h834dp-port-xhdpi") fun phone()=checklist()
    @Test @Config(qualifiers="w834dp-h375dp-land-mdpi") fun landscape()=checklist()
    @Test @Config(qualifiers="w800dp-h1280dp-port-mdpi") fun tablet()=checklist()
}
