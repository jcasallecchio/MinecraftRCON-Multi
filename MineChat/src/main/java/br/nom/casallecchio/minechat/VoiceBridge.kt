package br.nom.casallecchio.minechat

import android.content.*
import android.os.*
import kotlinx.coroutines.*

// Only the system's null-intent restart can use this short-lived snapshot.
// Never start a microphone at boot, by timer or just because the UI opened.
internal class VoiceRecovery(context:Context) {
    private val prefs=context.getSharedPreferences("active-voice",Context.MODE_PRIVATE)
    private var savedAt=-1L
    private var controls:Pair<Boolean,Set<String>>?=null

    fun save(s:VoiceState, now:Long=SystemClock.elapsedRealtime()){
        val next=s.muted to s.ignored
        if(controls==next && now-savedAt<30000L)return
        val edit=prefs.edit().putLong("seen",now).putBoolean("muted",s.muted)
            .putStringSet("ignored",s.ignored.toSet())
        if(controls!=next) edit.commit() else edit.apply()
        controls=next
        savedAt=now
    }
    fun restore(now:Long=SystemClock.elapsedRealtime()):VoiceState? {
        val seen=prefs.getLong("seen",-1)
        if(seen<0 || now-seen !in 0L..180000L)return null
        return VoiceState(muted=prefs.getBoolean("muted",true),
            ignored=prefs.getStringSet("ignored",emptySet()).orEmpty().toSet())
    }
    fun clear(){prefs.edit().clear().commit();controls=null}
}

// The private binder carries UI data and the RMS level, never audio or credentials.
internal class VoiceUpdates(private val scope:CoroutineScope) {
    private var client:Messenger?=null
    val visible get()=client!=null
    private var meter:Job?=null
    private val messenger=Messenger(Handler(Looper.getMainLooper()){ msg ->
        detach()
        client=msg.replyTo
        send(VoiceService.state.value)
        if(client!=null)meter=scope.launch {
            while(isActive){
                deliver(Message.obtain(null,2,VoiceService.level.value.toBits(),0))
                delay(70)
            }
        }
        true
    })
    val binder get()=messenger.binder
    fun detach(){meter?.cancel();meter=null;client=null}
    private fun deliver(msg:Message){
        try{client?.send(msg)}catch(_:RemoteException){detach()}
    }
    fun send(s:VoiceState){
        if(client!=null) deliver(Message.obtain(null,1).apply {
            data=Bundle().apply {putSerializable("voice",s)}
        })
    }
}

internal class VoiceUi:ServiceConnection {
    private var bound=false
    private val receiver=Messenger(Handler(Looper.getMainLooper()){msg->
        if(bound) when(msg.what){
            1->{
                msg.data.classLoader=VoiceState::class.java.classLoader
                @Suppress("DEPRECATION")
                val state=msg.data.getSerializable("voice") as? VoiceState
                if(state!=null)VoiceService.state.value=state
            }
            2->VoiceService.level.value=Float.fromBits(msg.arg1)
        }
        true
    })
    fun attach(ctx:Context){
        // Observe only. Binding with flags=0 never starts a stopped service.
        bound=ctx.bindService(Intent(ctx,VoiceService::class.java),this,0)
    }
    fun detach(ctx:Context){
        if(bound)ctx.unbindService(this)
        bound=false
        VoiceService.level.value=0f
        VoiceService.state.value=VoiceState()
    }
    override fun onServiceConnected(name:ComponentName?, binder:IBinder?){
        if(binder==null)return
        try{Messenger(binder).send(Message.obtain(null,1).apply{replyTo=receiver})}
        catch(_:RemoteException){onServiceDisconnected(name)}
    }
    override fun onServiceDisconnected(name:ComponentName?){
        VoiceService.level.value=0f
        if(VoiceService.state.value.running)VoiceService.state.value=VoiceState()
    }
}
