package br.nom.casallecchio.minechat

import android.content.Context
import android.media.AudioAttributes
import kotlinx.coroutines.*
import org.json.JSONObject
import org.webrtc.*
import org.webrtc.PeerConnection.*
import org.webrtc.audio.JavaAudioDeviceModule
import android.os.SystemClock

data class Neighbor(val name:String,val distance:Double,val connected:Boolean=false):java.io.Serializable
fun volumeAt(blocks:Double,range:Int=40)=(1.0-blocks/range.coerceIn(10,200).toDouble()).coerceIn(0.0,1.0)
const val DEFAULT_GAIN=2.5f
fun playbackGain(blocks:Double, gain:Float, ignored:Boolean,range:Int=40)=
    if(ignored) 0.0 else volumeAt(blocks,range)*gain.coerceIn(0.5f,4f)

// All peer operations run on Main. WebRTC callbacks only enqueue work.
class Radio(ctx:Context, private val scope:CoroutineScope, private val session:JSONObject,
            private val send:suspend (String,JSONObject)->Unit) {
    private val peers=mutableMapOf<String,Link>()
    private val self=session.getString("peer")
    private val servers=mutableListOf<IceServer>()
    private val factory:PeerConnectionFactory
    private val audio:AudioSource
    private val mic:AudioTrack
    var muted=false
        set(value){field=value; mic.setEnabled(!value && peers.isNotEmpty())}
    val ignored=mutableSetOf<String>()
    var playback=DEFAULT_GAIN
        set(value){field=value;peers.values.forEach{it.gain()}}
    private var closed=false
    private var voiceRange=40
    init {
        val list=session.getJSONArray("iceServers")
        for(i in 0 until list.length()){
            val s=list.getJSONObject(i)
            servers.add(IceServer.builder(s.getString("urls")).setUsername(s.optString("username"))
                .setPassword(s.optString("credential")).createIceServer())
        }
        PeerConnectionFactory.initialize(PeerConnectionFactory.InitializationOptions.builder(ctx.applicationContext).createInitializationOptions())
        val adm=JavaAudioDeviceModule.builder(ctx.applicationContext)
            .setUseLowLatency(true)
            .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
            .setSamplesReadyCallback { sample ->
            val bytes=sample.data
            var energy=0.0
            var count=0
            var i=0
            while(i+1<bytes.size){
                val v=((bytes[i].toInt() and 255) or (bytes[i+1].toInt() shl 8)).toShort().toDouble()/32768.0
                energy+=v*v
                count++
                i+=2
            }
            VoiceService.level.value=if(count>0) kotlin.math.sqrt(energy/count).toFloat() else 0f
        }.createAudioDeviceModule()
        factory=PeerConnectionFactory.builder().setAudioDeviceModule(adm).createPeerConnectionFactory()
        adm.release()
        audio=factory.createAudioSource(MediaConstraints().apply {
            listOf("googEchoCancellation","googNoiseSuppression","googAutoGainControl").forEach {
                optional.add(MediaConstraints.KeyValuePair(it,"true"))
            }
        })
        mic=factory.createAudioTrack("voice",audio)
        mic.setEnabled(false)
    }

    private inner class Link(val id:String,var person:Neighbor):Observer {
        val pc=checkNotNull(factory.createPeerConnection(RTCConfiguration(servers).apply {
            sdpSemantics=SdpSemantics.UNIFIED_PLAN
            audioJitterBufferMaxPackets=20
            audioJitterBufferFastAccelerate=true
        },this))
        var remote:AudioTrack?=null
        var ready=false
        var established=false
        val pending=mutableListOf<IceCandidate>()
        val created=SystemClock.elapsedRealtime()
        var rttMs:Int?=null
        var bufferedMs:Int?=null
        var relay:Boolean?=null
        var lastRead=0L
        var lastDelay=0.0
        var lastCount=0.0
        fun measure(){
            val now=SystemClock.elapsedRealtime()
            if(!established || now-lastRead<5000)return
            lastRead=now
            pc.getStats(RTCStatsCollectorCallback { report ->
                val stats=report.statsMap
                val pairId=stats.values.firstOrNull{it.type=="transport"}?.members?.get("selectedCandidatePairId") as? String
                val pair=pairId?.let{stats[it]?.members}
                val rtt=(pair?.get("currentRoundTripTime") as? Number)?.toDouble()
                val types=listOf("localCandidateId","remoteCandidateId").mapNotNull { key ->
                    (pair?.get(key) as? String)?.let{stats[it]?.members?.get("candidateType") as? String}
                }
                val inbound=stats.values.firstOrNull{it.type=="inbound-rtp"}?.members
                val delay=(inbound?.get("jitterBufferDelay") as? Number)?.toDouble()
                val count=(inbound?.get("jitterBufferEmittedCount") as? Number)?.toDouble()
                dispatch{
                    relay=if(types.size==2)"relay" in types else null
                    rttMs=rtt?.let{(1000*it).toInt()}
                    if(delay!=null && count!=null){
                        bufferedMs=if(count>lastCount && delay>=lastDelay)
                            (1000*(delay-lastDelay)/(count-lastCount)).toInt() else null
                        lastCount=count
                        lastDelay=delay
                    }
                }
            })
        }
        init { pc.addTrack(mic,listOf("minechat")) }
        fun live()=!closed && peers[id]===this
        fun dispatch(block:suspend ()->Unit) {
            scope.launch {
                if(live()) try { block() } catch(e:CancellationException){throw e}
                catch(_:Exception){drop()}
            }
        }
        fun drop(){ if(live()){peers.remove(id);pc.dispose();if(peers.isEmpty()) mic.setEnabled(false)} }
        fun gain(){remote?.setVolume(playbackGain(person.distance,playback,person.name in ignored,voiceRange))}
        fun observer(created:((SessionDescription)->Unit)?=null, applied:(()->Unit)?=null)=object:SdpObserver{
            override fun onCreateSuccess(s:SessionDescription){dispatch{created?.invoke(s)}}
            override fun onSetSuccess(){dispatch{applied?.invoke()}}
            override fun onCreateFailure(error:String){dispatch{drop()}}
            override fun onSetFailure(error:String){dispatch{drop()}}
        }
        fun negotiate(offer:Boolean){
            val cb=observer(created={s->
                pc.setLocalDescription(observer(applied={
                    dispatch{send(id,JSONObject().put("type",s.type.canonicalForm()).put("sdp",s.description))}
                }),s)
            })
            if(offer)pc.createOffer(cb,MediaConstraints()) else pc.createAnswer(cb,MediaConstraints())
        }
        fun receive(signal:JSONObject){
            when(val kind=signal.optString("type")){
                "ice"->{
                    val c=signal.getJSONObject("candidate")
                    val ice=IceCandidate(c.optString("sdpMid"),c.optInt("sdpMLineIndex"),c.getString("candidate"))
                    if(ready)pc.addIceCandidate(ice) else if(pending.size<64)pending.add(ice)
                }
                "offer","answer"->{
                    if((kind=="offer")!=(id<self))return
                    pc.setRemoteDescription(observer(applied={
                        ready=true
                        pending.forEach{pc.addIceCandidate(it)}
                        pending.clear()
                        if(kind=="offer")negotiate(false)
                    }),SessionDescription(SessionDescription.Type.fromCanonicalForm(kind),signal.getString("sdp")))
                }
            }
        }
        override fun onIceCandidate(c:IceCandidate){dispatch{
            val candidate=JSONObject().put("candidate",c.sdp).put("sdpMid",c.sdpMid).put("sdpMLineIndex",c.sdpMLineIndex)
            send(id,JSONObject().put("type","ice").put("candidate",candidate))
        }}
        override fun onAddTrack(receiver:RtpReceiver,streams:Array<out MediaStream>){
            val track=receiver.track() as? AudioTrack ?: return
            dispatch{remote=track;gain()}
        }
        override fun onIceConnectionChange(state:IceConnectionState){dispatch{
            established=state==IceConnectionState.CONNECTED || state==IceConnectionState.COMPLETED
            if(state==IceConnectionState.FAILED || state==IceConnectionState.CLOSED)drop()
        }}
        override fun onSignalingChange(state:SignalingState){}
        override fun onIceConnectionReceivingChange(value:Boolean){}
        override fun onIceGatheringChange(state:IceGatheringState){}
        override fun onIceCandidatesRemoved(c:Array<out IceCandidate>){}
        override fun onAddStream(stream:MediaStream){}
        override fun onRemoveStream(stream:MediaStream){}
        override fun onDataChannel(channel:DataChannel){channel.close()}
        override fun onRenegotiationNeeded(){}
    }
    fun quality():JSONObject? {
        val active=peers.values.filter{it.established}
        if(active.isEmpty())return null
        active.forEach{it.measure()}
        return JSONObject().put("rttMs",active.mapNotNull{it.rttMs}.maxOrNull())
            .put("bufferMs",active.mapNotNull{it.bufferedMs}.maxOrNull())
            .put("relay",if(active.all{it.relay!=null}) active.any{it.relay==true} else null)
    }
    fun silence(name:String){if(!ignored.add(name))ignored.remove(name); peers.values.forEach{it.gain()}}
    fun update(data:JSONObject):List<Neighbor>{
        voiceRange=data.optInt("range",40).coerceIn(10,200)
        val near=mutableMapOf<String,Neighbor>()
        val list=data.getJSONArray("peers")
        if(data.getBoolean("available")) for(i in 0 until list.length()){
            val p=list.getJSONObject(i)
            val distance=p.getDouble("distance")
            if(distance in 0.0..voiceRange.toDouble())near[p.getString("id")]=Neighbor(p.getString("name"),distance)
        }
        peers.values.toList().forEach{link->
            val p=near[link.id]
            if(p==null || (!link.established && SystemClock.elapsedRealtime()-link.created>25000))link.drop()
            else {link.person=p;link.gain()}
        }
        val signals=data.getJSONArray("signals")
        for(i in 0 until signals.length()){
            val item=signals.getJSONObject(i)
            val id=item.getString("from")
            val person=near[id] ?: continue
            val signal=item.getJSONObject("signal")
            if(signal.optString("type")=="offer" && id<self && peers[id]?.ready==true)peers[id]?.drop()
            if(id>self && id !in peers)continue
            peers.getOrPut(id){Link(id,person)}.receive(signal)
        }
        near.forEach{(id,p)-> if(self<id && id !in peers){
            val link=Link(id,p)
            peers[id]=link
            link.negotiate(true)
        }}
        mic.setEnabled(!muted && peers.isNotEmpty())
        return near.map{(id,p)->p.copy(connected=peers[id]?.established==true)}
    }
    fun reset(){peers.values.toList().forEach{it.drop()};mic.setEnabled(false)}
    fun close(){reset();closed=true;mic.dispose();audio.dispose();factory.dispose()}
}
