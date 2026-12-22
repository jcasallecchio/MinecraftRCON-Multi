package br.nom.casallecchio.minechat

import android.content.Context
import android.content.Intent
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.PixelFormat
import android.provider.Settings
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import kotlin.math.abs

// The service owns the overlay. Removing it never stops the audio service.
internal class VoiceOverlay(private val context:Context) {
    private val wm=context.getSystemService(WindowManager::class.java)
    private var badge:View?=null
    private fun dp(n:Int)=(n*context.resources.displayMetrics.density+0.5f).toInt()
    fun show(){
        if(badge!=null || !Settings.canDrawOverlays(context))return
        val prefs=context.getSharedPreferences("overlay",Context.MODE_PRIVATE)
        val params=WindowManager.LayoutParams(dp(44),dp(44),
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,PixelFormat.TRANSLUCENT).apply {
            gravity=Gravity.TOP or Gravity.START
            x=prefs.getInt("x",dp(8));y=prefs.getInt("y",dp(120))
        }
        val view=object:View(context){
            private val paint=Paint(Paint.ANTI_ALIAS_FLAG)
            override fun onDraw(c:Canvas){
                val s=width/44f
                c.save();c.scale(s,s)
                paint.style=Paint.Style.FILL
                paint.color=Color.argb(225,16,27,24)
                c.drawCircle(22f,22f,21f,paint)
                paint.color=if(VoiceService.state.value.muted || VoiceService.state.value.forcedMute)
                    Color.rgb(239,125,105) else Color.rgb(166,223,118)
                c.drawRoundRect(19f,10f,25f,24f,3f,3f,paint)
                paint.style=Paint.Style.STROKE
                paint.strokeWidth=2f;paint.strokeCap=Paint.Cap.ROUND
                c.drawArc(15f,15f,29f,29f,0f,180f,false,paint)
                c.drawLine(22f,29f,22f,34f,paint)
                c.drawLine(18f,34f,26f,34f,paint)
                if(VoiceService.state.value.muted || VoiceService.state.value.forcedMute)
                    c.drawLine(12f,11f,32f,34f,paint)
                c.restore()
            }
        }
        var downX=0f;var downY=0f;var x=0;var y=0;var moved=false
        view.contentDescription="Controle do microfone MineChat"
        view.setOnTouchListener { _,e->
            when(e.actionMasked){
                MotionEvent.ACTION_DOWN->{downX=e.rawX;downY=e.rawY;x=params.x;y=params.y;moved=false;true}
                MotionEvent.ACTION_MOVE->{
                    val dx=e.rawX-downX;val dy=e.rawY-downY
                    if(abs(dx)>dp(5) || abs(dy)>dp(5))moved=true
                    if(moved){
                        val metrics=context.resources.displayMetrics
                        params.x=(x+dx.toInt()).coerceIn(0,(metrics.widthPixels-dp(44)).coerceAtLeast(0))
                        params.y=(y+dy.toInt()).coerceIn(0,(metrics.heightPixels-dp(44)).coerceAtLeast(0))
                        runCatching{wm.updateViewLayout(view,params)}
                    };true
                }
                MotionEvent.ACTION_UP->{
                    if(moved)prefs.edit().putInt("x",params.x).putInt("y",params.y).apply()
                    else if(!VoiceService.state.value.forcedMute)
                        context.startService(Intent(context,VoiceService::class.java).setAction(VoiceService.MUTE))
                    true
                }
                else->true
            }
        }
        if(runCatching{wm.addView(view,params)}.isSuccess)badge=view
    }
    fun refresh(){badge?.invalidate()}
    fun hide(){badge?.let{runCatching{wm.removeView(it)}};badge=null}
}
