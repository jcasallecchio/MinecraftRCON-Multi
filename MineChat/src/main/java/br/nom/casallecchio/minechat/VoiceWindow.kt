package br.nom.casallecchio.minechat

import android.app.*
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.drawable.Icon
import android.os.Bundle
import android.util.Rational
import android.view.Gravity
import android.widget.TextView
import android.widget.Toast
import kotlinx.coroutines.*

// Lightweight controls in the voice process. Opening this activity never starts audio.
class VoiceWindow:Activity() {
    private val scope=CoroutineScope(SupervisorJob()+Dispatchers.Main)
    private var attempted=false
    private var pinned=false
    private lateinit var label:TextView
    private fun params(s:VoiceState):PictureInPictureParams{
        val title=if(s.muted)"Reativar" else "Silenciar"
        val intent=PendingIntent.getService(this,1,Intent(this,VoiceService::class.java)
            .setAction(VoiceService.MUTE),PendingIntent.FLAG_IMMUTABLE)
        val toggle=RemoteAction(Icon.createWithResource(this,R.drawable.mic),title,title,intent)
        toggle.isEnabled=!s.forcedMute
        return PictureInPictureParams.Builder().setAspectRatio(Rational(21,10))
            .setActions(listOf(toggle)).build()
    }
    override fun onCreate(savedInstanceState:Bundle?){
        super.onCreate(savedInstanceState)
        label=TextView(this).apply {
            gravity=Gravity.CENTER
            setBackgroundColor(Color.rgb(16,27,24))
            setTextColor(Color.rgb(166,223,118))
            setTypeface(android.graphics.Typeface.DEFAULT_BOLD)
            setAutoSizeTextTypeUniformWithConfiguration(9,20,1,android.util.TypedValue.COMPLEX_UNIT_SP)
            maxLines=2
        }
        setContentView(label)
        scope.launch {
            VoiceService.state.collect { s->
                if(!s.running){finish();return@collect}
                val title=if(s.muted || s.forcedMute)"Silenciado" else s.title
                label.text="MineChat · "+s.nearby.size+" perto\n"+title
                if(isInPictureInPictureMode)setPictureInPictureParams(params(s))
            }
        }
    }
    override fun onWindowFocusChanged(focus:Boolean){
        super.onWindowFocusChanged(focus)
        if(!focus || attempted || isFinishing || isInPictureInPictureMode)return
        attempted=true
        if(!runCatching{enterPictureInPictureMode(params(VoiceService.state.value))}.getOrDefault(false)){
            Toast.makeText(this,"Janela flutuante indisponível. Confira a permissão de imagem em imagem.",Toast.LENGTH_LONG).show()
            finish()
        }
    }
    override fun onPictureInPictureModeChanged(active:Boolean, config:Configuration){
        super.onPictureInPictureModeChanged(active,config)
        if(active)pinned=true else if(pinned)finish()
    }
    override fun onDestroy(){scope.cancel();super.onDestroy()}
}
