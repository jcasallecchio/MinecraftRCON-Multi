package br.nom.casallecchio.minechat

import android.app.*
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.MutableStateFlow
import org.json.JSONObject
import android.media.AudioRecord
import android.media.AudioFormat
import android.media.MediaRecorder

data class VoiceState(val running:Boolean=false,val muted:Boolean=false,val title:String="Voz desligada",
                      val nearby:List<Neighbor> = emptyList(),val ignored:Set<String> = emptySet(),
                      val profile:Profile?=null,val forcedMute:Boolean=false)
class VoiceService:Service(){
    companion object {
        val level=MutableStateFlow(0f)
        val state=MutableStateFlow(VoiceState())
        const val START="start"
        const val STOP="stop"
        const val MUTE="mute"
        const val SILENCE="silence"
        const val CHANNEL="voice"
    }
    private val scope=CoroutineScope(SupervisorJob()+Dispatchers.Main)
    private val api by lazy { Api(applicationContext) }
    private var radio:Radio?=null
    private var meter:AudioRecord?=null
    private var meterJob:Job?=null
    private fun stopMeter(){
        meterJob?.cancel()
        meterJob=null
        val recorder=meter
        meter=null
        runCatching{recorder?.stop()}
        recorder?.release()
        level.value=0f
    }
    @Suppress("MissingPermission")
    private fun startMeter(){
        if(meter!=null)return
        val size=AudioRecord.getMinBufferSize(48000,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT)
        if(size<=0)return
        val recorder=runCatching{AudioRecord(MediaRecorder.AudioSource.VOICE_COMMUNICATION,48000,
            AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT,maxOf(size,4096))}.getOrNull() ?: return
        if(recorder.state!=AudioRecord.STATE_INITIALIZED){recorder.release();return}
        try{recorder.startRecording()}catch(_:Exception){recorder.release();return}
        meter=recorder
        meterJob=scope.launch(Dispatchers.IO){
            val samples=ShortArray(1024)
            while(isActive){
                val n=runCatching{recorder.read(samples,0,samples.size,AudioRecord.READ_NON_BLOCKING)}.getOrDefault(0)
                if(n>0){
                    var sum=0.0
                    for(i in 0 until n){val v=samples[i]/32768.0;sum+=v*v}
                    level.value=kotlin.math.sqrt(sum/n).toFloat()
                }
                delay(35)
            }
        }
    }
    private var failure:String?=null
    private var lastNotice=""
    private val manager get()=getSystemService(NotificationManager::class.java)
    override fun onBind(intent:Intent?)=null
    private fun notification(s:VoiceState):Notification {
        val flags=PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        fun action(name:String)=PendingIntent.getService(this,0,Intent(this,VoiceService::class.java).setAction(name),flags)
        return Notification.Builder(this,CHANNEL).setSmallIcon(R.drawable.mic)
            .setContentIntent(PendingIntent.getActivity(this,0,Intent(this,MainActivity::class.java),flags))
            .setContentTitle("MineChat · "+if(s.muted)"Microfone silenciado" else s.title)
            .setContentText(if(s.nearby.isEmpty())"Sem transmissão de áudio" else "Por perto: "+s.nearby.size)
            .setOngoing(true).setOnlyAlertOnce(true).setCategory(Notification.CATEGORY_SERVICE)
            .addAction(Notification.Action.Builder(null as android.graphics.drawable.Icon?,if(s.muted)"Reativar" else "Silenciar",action(MUTE)).build())
            .addAction(Notification.Action.Builder(null as android.graphics.drawable.Icon?,"Encerrar",action(STOP)).build()).build()
    }
    private fun publish(s:VoiceState){
        state.value=s
        val key=s.title+s.muted+s.nearby.size
        if(lastNotice!=key){lastNotice=key; manager.notify(42,notification(s))}
    }
    override fun onStartCommand(intent:Intent?,flags:Int,startId:Int):Int{
        val s=state.value
        when {
            intent?.action==STOP -> stopSelf()
            intent?.action==START && !s.running -> {
                manager.createNotificationChannel(NotificationChannel(CHANNEL,"Voz por proximidade",NotificationManager.IMPORTANCE_LOW))
                val initial=VoiceState(running=true,title="Conectando…")
                try {
                    if(Build.VERSION.SDK_INT>=30) startForeground(42,notification(initial),ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE)
                    else startForeground(42,notification(initial))
                    state.value=initial
                    scope.launch { runVoice() }
                } catch(_:SecurityException){failure="Confira a permissão do microfone.";stopSelf()}
            }
            !s.running -> stopSelf()
            intent?.action==MUTE -> {radio?.muted=!s.muted || s.forcedMute;publish(s.copy(muted=!s.muted))}
            intent?.action==SILENCE -> {
                val name=intent.getStringExtra("name") ?: return START_NOT_STICKY
                radio?.silence(name)
                publish(s.copy(ignored=radio?.ignored?.toSet().orEmpty()))
            }
        }
        return START_NOT_STICKY
    }
    private suspend fun runVoice(){
        var retries=0
        while(scope.isActive){
            try{
                if(radio==null){
                    val session=api.call("connect")
                    publish(state.value.copy(profile=session.profile()))
                    radio=Radio(applicationContext,scope,session){id,msg->
                        api.call("signal",JSONObject().put("target",id).put("signal",msg))
                    }.also{it.muted=state.value.muted;it.ignored.addAll(state.value.ignored)}
                }
                val r=radio!!
                val response=api.call("poll",JSONObject().put("speaking",level.value>0.025f && !state.value.muted))
                val forced=response.optBoolean("muted")
                val hasPeers=response.getJSONArray("peers").length()>0
                if(hasPeers || state.value.muted || forced)stopMeter() else startMeter()
                r.muted=state.value.muted || forced
                val near=r.update(response)
                val title=when{
                    !response.getBoolean("available")->"Aguardando você no mundo"
                    near.isEmpty()->"Ninguém por perto"
                    near.none{it.connected}->"Conectando áudio…"
                    else->"Voz ativa"
                }
                publish(state.value.copy(title=title,nearby=near,forcedMute=forced))
                retries=0
                delay(2000)
            }catch(e:CancellationException){throw e}
            catch(e:Exception){
                radio?.close();radio=null
                if(e is ApiError && e.status==403){failure="Vínculo expirado. Use /voz novamente.";stopSelf();return}
                if(++retries>=8){failure="Não foi possível conectar. Confira sua rede.";stopSelf();return}
                publish(state.value.copy(title="Reconectando…",nearby=emptyList()))
                delay(minOf(10000L,1500L*retries))
            }
        }
    }
    override fun onDestroy(){
        stopMeter()
        level.value=0f
        scope.cancel()
        radio?.close()
        radio=null
        state.value=VoiceState(title=failure ?: "Voz desligada")
        stopForeground(STOP_FOREGROUND_REMOVE)
        CoroutineScope(Dispatchers.IO).launch {runCatching{api.call("leave")}}
        super.onDestroy()
    }
}
