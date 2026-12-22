package br.nom.casallecchio.minechat

import android.app.*
import android.content.Intent
import android.content.res.Configuration
import android.graphics.*
import android.graphics.drawable.Icon
import android.os.Bundle
import android.util.Rational
import android.view.View
import android.widget.Toast
import kotlinx.coroutines.*

class VoiceWindow:Activity() {
    private val scope=CoroutineScope(SupervisorJob()+Dispatchers.Main)
    private var attempted=false
    private var pinned=false
    private lateinit var badge:Badge
    private var state=VoiceState()
    private fun toggleIntent()=PendingIntent.getService(this,1,Intent(this,VoiceService::class.java)
        .setAction(VoiceService.MUTE),PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    private fun params(s:VoiceState):PictureInPictureParams {
        val title=if(s.muted)"Reativar microfone" else "Silenciar microfone"
        val action=RemoteAction(Icon.createWithResource(this,R.drawable.mic),title,title,toggleIntent())
        action.isEnabled=!s.forcedMute
        return PictureInPictureParams.Builder().setAspectRatio(Rational(1,1))
            .setActions(listOf(action)).build()
    }
    private inner class Badge:View(this@VoiceWindow) {
        private val paint=Paint(Paint.ANTI_ALIAS_FLAG)
        init { setLayerType(View.LAYER_TYPE_SOFTWARE,null); setOnClickListener {
            if(!state.forcedMute) startService(Intent(this@VoiceWindow,VoiceService::class.java).setAction(VoiceService.MUTE))
        } }
        override fun onDraw(canvas:Canvas) {
            val size=minOf(width,height).toFloat()
            canvas.save()
            canvas.translate((width-size)/2,(height-size)/2)
            canvas.scale(size/100f,size/100f)
            paint.color=Color.rgb(16,27,24)
            canvas.drawCircle(50f,50f,49f,paint)
            val color=if(state.muted || state.forcedMute) Color.rgb(235,125,105) else Color.rgb(166,223,118)
            paint.color=color
            paint.style=Paint.Style.STROKE
            paint.strokeWidth=3f
            canvas.drawCircle(50f,50f,44f,paint)
            paint.strokeWidth=4f
            paint.strokeCap=Paint.Cap.ROUND
            paint.style=Paint.Style.FILL
            canvas.drawRoundRect(43f,25f,57f,53f,7f,7f,paint)
            paint.style=Paint.Style.STROKE
            canvas.drawArc(35f,34f,65f,63f,0f,180f,false,paint)
            canvas.drawLine(50f,63f,50f,72f,paint)
            canvas.drawLine(43f,72f,57f,72f,paint)
            if(state.muted || state.forcedMute) canvas.drawLine(31f,27f,69f,72f,paint)
            canvas.restore()
        }
    }
    override fun onCreate(savedInstanceState:Bundle?){
        super.onCreate(savedInstanceState)
        badge=Badge()
        setContentView(badge)
        scope.launch {
            VoiceService.state.collect { s->
                state=s
                if(!s.running){finish();return@collect}
                badge.contentDescription=if(s.muted)"Reativar microfone" else "Silenciar microfone"
                badge.invalidate()
                if(isInPictureInPictureMode)setPictureInPictureParams(params(s))
            }
        }
    }
    override fun onWindowFocusChanged(focus:Boolean){
        super.onWindowFocusChanged(focus)
        if(!focus || attempted || isFinishing || isInPictureInPictureMode)return
        attempted=true
        if(!runCatching{enterPictureInPictureMode(params(state))}.getOrDefault(false)){
            Toast.makeText(this,"Janela flutuante indisponível.",Toast.LENGTH_LONG).show()
            finish()
        }
    }
    override fun onPictureInPictureModeChanged(active:Boolean, config:Configuration){
        super.onPictureInPictureModeChanged(active,config)
        if(active)pinned=true else if(pinned)finish()
    }
    override fun onDestroy(){scope.cancel();super.onDestroy()}
}
